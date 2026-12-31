//! Serves files that are still being downloaded to a video player, over HTTP on
//! this computer only. The player reads the file as if it was complete: a part
//! that is missing is downloaded first and sent as soon as it arrives.

use std::{
    collections::HashMap,
    convert::Infallible,
    io::{Error, ErrorKind, Result, SeekFrom},
    net::Ipv4Addr,
    ops::Range,
    path::{Path, PathBuf},
    sync::{
        Arc, Mutex, MutexGuard, PoisonError,
        atomic::{AtomicU64, Ordering},
    },
    time::Duration,
};

use bytes::{Bytes, BytesMut};
use futures_util::{future::BoxFuture, stream::try_unfold};
use http_body_util::{BodyExt, Empty, StreamBody, combinators::UnsyncBoxBody};
use hyper::{
    Method, Request, Response, StatusCode,
    body::Frame,
    header::{self, HeaderValue},
    server::conn::http1,
    service::service_fn,
};
use hyper_util::rt::TokioIo;
use log::{debug, info, warn};
use percent_encoding::{NON_ALPHANUMERIC, utf8_percent_encode};
use tokio::{
    fs::File,
    io::{AsyncReadExt, AsyncSeekExt},
    net::TcpListener,
    time::{Instant, sleep},
};

/// How much to download ahead of the player.
const READ_AHEAD: u64 = 32 * 1024 * 1024;
/// How much of that the player needs soon, so it is worth downloading some of it
/// twice to get it from the fastest peers. Players read several places in the
/// first megabytes before they start.
const HURRY_AHEAD: u64 = 8 * 1024 * 1024;
/// How much of the start and the end to download before a player asks. They read
/// both first, as the index of a video is often at the end.
const FILE_EDGE: u64 = 1024 * 1024;
const CHUNK_SIZE: u64 = 256 * 1024;

const POLL_INTERVAL: Duration = Duration::from_millis(200);
/// How often the missing pieces are asked for again while waiting for them.
const PRIORITIZE_INTERVAL: Duration = Duration::from_secs(2);
/// How long the torrent may be out of the session, which is started again when
/// some of the settings change.
const GONE_TIMEOUT: Duration = Duration::from_secs(10);

type Body = UnsyncBoxBody<Bytes, Error>;

/// The torrent that a streamed file belongs to.
pub trait Pieces: Send + Sync {
    /// The pieces of the range that are not downloaded yet, or `None` if the
    /// torrent is not in the session. With `prioritize`, they are downloaded
    /// before anything else, in their order. Those before `hurried` are needed
    /// so soon that slow peers must not hold them up.
    fn missing(
        &self,
        pieces: Range<i32>,
        hurried: i32,
        prioritize: bool,
    ) -> BoxFuture<'_, Option<Vec<i32>>>;

    /// A player does not wait for these pieces any more. Those that another one
    /// still needs, i.e. that are wanted at that moment, stay prioritized.
    fn release<'a>(
        &'a self,
        pieces: Range<i32>,
        is_wanted: &'a (dyn Fn(i32) -> bool + Send + Sync),
    ) -> BoxFuture<'a, ()>;
}

/// A file on the disk and its position in the torrent.
#[derive(Clone, Debug)]
pub struct TorrentFile {
    pub path: PathBuf,
    /// Where the file starts in the torrent.
    pub offset: u64,
    pub size: u64,
    pub piece_length: u64,
}

impl TorrentFile {
    fn piece_at(&self, position: u64) -> i32 {
        ((self.offset + position) / self.piece_length) as i32
    }

    /// The pieces that hold the given bytes of the file.
    fn pieces_of(&self, bytes: Range<u64>) -> Range<i32> {
        let end = bytes.end.min(self.size);
        if bytes.start >= end {
            return 0..0;
        }
        self.piece_at(bytes.start)..self.piece_at(end - 1) + 1
    }

    fn pieces(&self) -> Range<i32> {
        self.pieces_of(0..self.size)
    }

    /// Where the piece ends in the file.
    fn piece_end(&self, piece: i32) -> u64 {
        ((piece as u64 + 1) * self.piece_length - self.offset).min(self.size)
    }
}

/// Where the data of a stream comes from.
#[derive(Clone, Copy, PartialEq)]
enum Source {
    /// Its torrent, so pieces may be missing.
    Torrent,
    /// The whole file is on the disk, and the torrent is not needed any more.
    Disk,
    /// The file will never be complete, or it was deleted.
    Gone,
}

struct MediaStream {
    info_hash: String,
    file: TorrentFile,
    pieces: Arc<dyn Pieces>,
    source: Mutex<Source>,
    /// What each reader needs next, by its number.
    wanted: Mutex<HashMap<u64, Range<i32>>>,
    next_reader: AtomicU64,
}

impl MediaStream {
    fn source(&self) -> Source {
        *lock(&self.source)
    }

    fn is_wanted(&self, piece: i32) -> bool {
        lock(&self.wanted)
            .values()
            .any(|pieces| pieces.contains(&piece))
    }
}

/// Nothing panics halfway through a change, so a poisoned lock can be used.
fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[derive(Default)]
struct Inner {
    port: tokio::sync::Mutex<Option<u16>>,
    /// By the secret part of their address.
    streams: Mutex<HashMap<String, Arc<MediaStream>>>,
}

#[derive(Clone, Default)]
pub struct StreamServer {
    inner: Arc<Inner>,
}

impl StreamServer {
    /// Makes the file available to a player and returns its address, which stays
    /// the same while the file is being downloaded. The start and the end of the
    /// file are downloaded right away.
    pub async fn open(
        &self,
        info_hash: &str,
        file: TorrentFile,
        pieces: Arc<dyn Pieces>,
    ) -> Result<String> {
        let port = self.start().await?;
        let name = file
            .path
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_default();
        let edges = [
            file.pieces_of(0..FILE_EDGE),
            file.pieces_of(file.size.saturating_sub(FILE_EDGE)..file.size),
        ];

        // added before anything is awaited, so that a removal of the torrent in
        // the meantime is noticed
        let token = self.register(info_hash, file, pieces.clone())?;
        for edge in edges {
            let hurried = edge.end;
            if pieces.missing(edge, hurried, true).await.is_none() {
                lock(&self.inner.streams).remove(&token);
                return Err(Error::new(ErrorKind::NotFound, "the torrent is gone"));
            }
        }

        Ok(format!(
            "http://{}:{port}/{token}/{}",
            Ipv4Addr::LOCALHOST,
            utf8_percent_encode(&name, NON_ALPHANUMERIC)
        ))
    }

    /// Returns the secret part of the address of the file.
    fn register(
        &self,
        info_hash: &str,
        file: TorrentFile,
        pieces: Arc<dyn Pieces>,
    ) -> Result<String> {
        let mut streams = lock(&self.inner.streams);

        let existing = streams.iter().find(|(_, stream)| {
            stream.info_hash == info_hash
                && stream.file.path == file.path
                && stream.source() == Source::Torrent
        });
        if let Some((token, _)) = existing {
            return Ok(token.clone());
        }

        // other programs can connect as well, so the address has to be secret
        let mut token = [0u8; 16];
        getrandom::fill(&mut token).map_err(|err| Error::other(err.to_string()))?;
        let token: String = token.iter().map(|byte| format!("{byte:02x}")).collect();

        streams.insert(
            token.clone(),
            Arc::new(MediaStream {
                info_hash: info_hash.to_string(),
                file,
                pieces,
                source: Mutex::new(Source::Torrent),
                wanted: Mutex::default(),
                next_reader: AtomicU64::new(0),
            }),
        );
        Ok(token)
    }

    /// Has to be called before the torrent leaves the session. Files that are
    /// complete and stay on the disk can be watched to the end, streams of all
    /// the others are closed.
    pub fn torrent_removed(
        &self,
        info_hash: &str,
        deletes_files: bool,
        missing: impl Fn(Range<i32>) -> Vec<i32>,
    ) {
        lock(&self.inner.streams).retain(|_, stream| {
            let mut source = lock(&stream.source);
            if stream.info_hash == info_hash && *source == Source::Torrent {
                *source = if !deletes_files && missing(stream.file.pieces()).is_empty() {
                    Source::Disk
                } else {
                    Source::Gone
                };
            }
            *source != Source::Gone
        });
    }

    /// Closes the streams of a file or of everything in a folder.
    pub fn file_deleted(&self, path: &Path) {
        lock(&self.inner.streams).retain(|_, stream| {
            let deleted = stream.file.path.starts_with(path);
            if deleted {
                *lock(&stream.source) = Source::Gone;
            }
            !deleted
        });
    }

    /// Starts the server unless it is running, and returns its port.
    async fn start(&self) -> Result<u16> {
        let mut port = self.inner.port.lock().await;
        if let Some(port) = *port {
            return Ok(port);
        }

        let listener = TcpListener::bind((Ipv4Addr::LOCALHOST, 0)).await?;
        let bound = listener.local_addr()?.port();
        *port = Some(bound);
        info!("stream: listening on port {bound}");

        let server = self.clone();
        tokio::spawn(async move {
            loop {
                match listener.accept().await {
                    Ok((connection, _)) => {
                        let server = server.clone();
                        tokio::spawn(async move {
                            let service = service_fn(move |request| {
                                let response = server.respond(&request);
                                async move { Ok::<_, Infallible>(response) }
                            });
                            let result = http1::Builder::new()
                                .serve_connection(TokioIo::new(connection), service)
                                .await;
                            // players close the connection to jump elsewhere
                            if let Err(err) = result {
                                debug!("stream: connection ended: {err}");
                            }
                        });
                    }
                    Err(err) => {
                        warn!("stream: cannot accept a connection: {err}");
                        sleep(POLL_INTERVAL).await;
                    }
                }
            }
        });

        Ok(bound)
    }

    fn respond<B>(&self, request: &Request<B>) -> Response<Body> {
        if !matches!(*request.method(), Method::GET | Method::HEAD) {
            return empty_response(StatusCode::METHOD_NOT_ALLOWED);
        }

        let token = request.uri().path().split('/').nth(1).unwrap_or_default();
        let Some(stream) = lock(&self.inner.streams).get(token).cloned() else {
            return empty_response(StatusCode::NOT_FOUND);
        };

        let size = stream.file.size;
        let range = request
            .headers()
            .get(header::RANGE)
            .and_then(|range| range.to_str().ok());
        let (status, bytes) = match parse_range(range, size) {
            RequestedRange::Whole => (StatusCode::OK, 0..size),
            RequestedRange::Part(bytes) => (StatusCode::PARTIAL_CONTENT, bytes),
            RequestedRange::Invalid => {
                let mut response = empty_response(StatusCode::RANGE_NOT_SATISFIABLE);
                set_header(
                    &mut response,
                    header::CONTENT_RANGE,
                    format!("bytes */{size}"),
                );
                return response;
            }
        };
        debug!("stream: {} bytes {bytes:?} of {size}", request.method());

        let mut response = empty_response(status);
        set_header(&mut response, header::ACCEPT_RANGES, "bytes".to_string());
        set_header(
            &mut response,
            header::CONTENT_TYPE,
            content_type(&stream.file.path).to_string(),
        );
        set_header(
            &mut response,
            header::CONTENT_LENGTH,
            (bytes.end - bytes.start).to_string(),
        );
        if status == StatusCode::PARTIAL_CONTENT {
            set_header(
                &mut response,
                header::CONTENT_RANGE,
                format!("bytes {}-{}/{size}", bytes.start, bytes.end - 1),
            );
        }
        if request.method() == Method::GET {
            *response.body_mut() = Reader::new(stream, bytes).into_body();
        }
        response
    }
}

fn empty_response(status: StatusCode) -> Response<Body> {
    let body = Empty::new().map_err(|never| match never {}).boxed_unsync();
    let mut response = Response::new(body);
    *response.status_mut() = status;
    response
}

fn set_header(response: &mut Response<Body>, name: header::HeaderName, value: String) {
    if let Ok(value) = HeaderValue::from_str(&value) {
        response.headers_mut().insert(name, value);
    }
}

fn content_type(path: &Path) -> &'static str {
    let extension = path
        .extension()
        .map(|extension| extension.to_string_lossy().to_lowercase());
    match extension.as_deref() {
        Some("mkv") => "video/x-matroska",
        Some("mp4" | "m4v") => "video/mp4",
        Some("webm") => "video/webm",
        Some("avi") => "video/x-msvideo",
        _ => "application/octet-stream",
    }
}

#[derive(Debug, PartialEq)]
enum RequestedRange {
    Whole,
    Part(Range<u64>),
    Invalid,
}

/// Understands a single range. The header may be ignored, so anything else,
/// like more ranges at once, is answered with the whole file.
fn parse_range(header: Option<&str>, size: u64) -> RequestedRange {
    let Some((first, last)) = header
        .and_then(|header| header.trim().strip_prefix("bytes="))
        .and_then(|range| range.split_once('-'))
    else {
        return RequestedRange::Whole;
    };

    let bytes = match (first.trim().parse::<u64>(), last.trim()) {
        (Ok(first), "") => first..size,
        (Ok(first), last) => match last.parse::<u64>() {
            Ok(last) if last >= first => first..last.saturating_add(1).min(size),
            _ => return RequestedRange::Whole,
        },
        // the last bytes of the file
        (Err(_), last) if first.trim().is_empty() => match last.parse::<u64>() {
            Ok(count) => size.saturating_sub(count)..size,
            Err(_) => return RequestedRange::Whole,
        },
        _ => return RequestedRange::Whole,
    };

    if bytes.start < bytes.end {
        RequestedRange::Part(bytes)
    } else {
        RequestedRange::Invalid
    }
}

/// Reads a part of the file for one request, waiting for what is missing.
struct Reader {
    stream: Arc<MediaStream>,
    number: u64,
    file: Option<File>,
    position: u64,
    end: u64,
    /// The piece that was last found to be downloaded.
    available: Option<i32>,
}

impl Reader {
    fn new(stream: Arc<MediaStream>, bytes: Range<u64>) -> Self {
        let number = stream.next_reader.fetch_add(1, Ordering::Relaxed);
        Reader {
            stream,
            number,
            file: None,
            position: bytes.start,
            end: bytes.end,
            available: None,
        }
    }

    fn into_body(self) -> Body {
        StreamBody::new(try_unfold(self, |mut reader| async move {
            let chunk = reader.next_chunk().await.inspect_err(|err| {
                warn!("stream: cannot read {:?}: {err}", reader.stream.file.path);
            })?;
            Ok::<_, Error>(chunk.map(|chunk| (Frame::data(chunk), reader)))
        }))
        .boxed_unsync()
    }

    async fn next_chunk(&mut self) -> Result<Option<Bytes>> {
        if self.position >= self.end {
            return Ok(None);
        }

        let piece = self.stream.file.piece_at(self.position);
        if self.available != Some(piece) {
            self.wait_for(piece).await?;
            self.available = Some(piece);
        }

        // the file may not exist before its first piece is downloaded
        let file = match &mut self.file {
            Some(file) => file,
            None => {
                let mut file = File::open(&self.stream.file.path).await?;
                file.seek(SeekFrom::Start(self.position)).await?;
                self.file.insert(file)
            }
        };

        let end = self
            .stream
            .file
            .piece_end(piece)
            .min(self.end)
            .min(self.position + CHUNK_SIZE);
        let mut chunk = BytesMut::zeroed((end - self.position) as usize);
        file.read_exact(&mut chunk).await?;
        self.position = end;
        Ok(Some(chunk.freeze()))
    }

    /// Waits until the piece at the current position is downloaded, and asks
    /// for the ones after it.
    async fn wait_for(&mut self, piece: i32) -> Result<()> {
        let stream = self.stream.clone();
        let ahead = stream
            .file
            .pieces_of(self.position..self.position.saturating_add(READ_AHEAD));
        let hurried = stream
            .file
            .pieces_of(self.position..self.position.saturating_add(HURRY_AHEAD))
            .end;
        lock(&stream.wanted).insert(self.number, ahead.clone());

        let mut prioritized: Option<Instant> = None;
        let mut gone: Option<Instant> = None;
        loop {
            match stream.source() {
                Source::Torrent => {}
                Source::Disk => return Ok(()),
                Source::Gone => {
                    return Err(Error::new(ErrorKind::NotFound, "the download was removed"));
                }
            }

            let prioritize = prioritized.is_none_or(|at| at.elapsed() >= PRIORITIZE_INTERVAL);
            if prioritize {
                prioritized = Some(Instant::now());
            }
            match stream
                .pieces
                .missing(ahead.clone(), hurried, prioritize)
                .await
            {
                Some(missing) if !missing.contains(&piece) => return Ok(()),
                Some(_) => gone = None,
                None if gone.get_or_insert_with(Instant::now).elapsed() >= GONE_TIMEOUT => {
                    return Err(Error::new(ErrorKind::NotFound, "the torrent is gone"));
                }
                // the new session has to be asked again
                None => prioritized = None,
            }
            sleep(POLL_INTERVAL).await;
        }
    }
}

impl Drop for Reader {
    fn drop(&mut self) {
        let Some(pieces) = lock(&self.stream.wanted).remove(&self.number) else {
            return;
        };
        if self.stream.source() != Source::Torrent {
            return;
        }
        // after a jump, what was ahead of the old position must not delay what
        // the player needs now
        if let Ok(runtime) = tokio::runtime::Handle::try_current() {
            let stream = self.stream.clone();
            runtime.spawn(async move {
                stream
                    .pieces
                    .release(pieces, &|piece| stream.is_wanted(piece))
                    .await;
            });
        }
    }
}

#[cfg(test)]
mod tests {
    use std::{collections::BTreeSet, sync::atomic::AtomicBool};

    use tokio::{io::AsyncWriteExt, net::TcpStream, time::timeout};

    use super::*;

    const PIECE: usize = 1000;
    /// The file starts in the middle of a piece, like in a batch.
    const OFFSET: usize = 2500;
    const SIZE: usize = 10_250;

    /// A torrent whose pieces arrive only when the test says so.
    #[derive(Default)]
    struct FakeTorrent {
        have: Mutex<BTreeSet<i32>>,
        prioritized: Mutex<Vec<i32>>,
        released: Mutex<Vec<i32>>,
        removed: AtomicBool,
    }

    impl FakeTorrent {
        fn missing_now(&self, pieces: Range<i32>) -> Vec<i32> {
            let have = self.have.lock().unwrap();
            pieces.filter(|piece| !have.contains(piece)).collect()
        }

        fn download(&self, pieces: Range<i32>) {
            self.have.lock().unwrap().extend(pieces);
        }
    }

    impl FakeTorrent {
        async fn wait_for_release(&self) -> Vec<i32> {
            for _ in 0..50 {
                let released = self.released.lock().unwrap().clone();
                if !released.is_empty() {
                    return released;
                }
                sleep(Duration::from_millis(100)).await;
            }
            panic!("nothing was released");
        }
    }

    impl Pieces for FakeTorrent {
        fn missing(
            &self,
            pieces: Range<i32>,
            _hurried: i32,
            prioritize: bool,
        ) -> BoxFuture<'_, Option<Vec<i32>>> {
            Box::pin(async move {
                if self.removed.load(Ordering::Relaxed) {
                    return None;
                }
                let missing = self.missing_now(pieces);
                if prioritize {
                    self.prioritized.lock().unwrap().extend(&missing);
                }
                Some(missing)
            })
        }

        fn release<'a>(
            &'a self,
            pieces: Range<i32>,
            is_wanted: &'a (dyn Fn(i32) -> bool + Send + Sync),
        ) -> BoxFuture<'a, ()> {
            Box::pin(async move {
                let released = pieces.filter(|&piece| !is_wanted(piece));
                self.released.lock().unwrap().extend(released);
            })
        }
    }

    struct Setup {
        server: StreamServer,
        torrent: Arc<FakeTorrent>,
        content: Vec<u8>,
        path: PathBuf,
        url: String,
    }

    impl Setup {
        fn file(&self) -> TorrentFile {
            torrent_file(&self.path)
        }
    }

    fn torrent_file(path: &Path) -> TorrentFile {
        TorrentFile {
            path: path.to_path_buf(),
            offset: OFFSET as u64,
            size: SIZE as u64,
            piece_length: PIECE as u64,
        }
    }

    impl Drop for Setup {
        fn drop(&mut self) {
            _ = std::fs::remove_file(&self.path);
        }
    }

    async fn setup(name: &str) -> Setup {
        let content: Vec<u8> = (0..SIZE).map(|i| (i % 251) as u8).collect();
        let path = std::env::temp_dir().join(format!("aniwari-{}-{name}", std::process::id()));
        std::fs::write(&path, &content).unwrap();

        let server = StreamServer::default();
        let torrent = Arc::new(FakeTorrent::default());
        let file = torrent_file(&path);
        let url = server.open("hash", file, torrent.clone()).await.unwrap();
        Setup {
            server,
            torrent,
            content,
            path,
            url,
        }
    }

    /// Sends a request and leaves the response to be read.
    async fn send(url: &str, method: &str, range: Option<&str>) -> TcpStream {
        let (host, path) = url["http://".len()..].split_once('/').unwrap();
        let mut connection = TcpStream::connect(host).await.unwrap();
        let range = range.map_or(String::new(), |range| format!("Range: {range}\r\n"));
        connection
            .write_all(
                format!(
                    "{method} /{path} HTTP/1.1\r\nHost: {host}\r\nConnection: close\r\n{range}\r\n"
                )
                .as_bytes(),
            )
            .await
            .unwrap();
        connection
    }

    /// Reads the response to its end and splits it into headers and body.
    async fn read(mut connection: TcpStream) -> (String, Vec<u8>) {
        let mut response = Vec::new();
        timeout(
            Duration::from_secs(20),
            connection.read_to_end(&mut response),
        )
        .await
        .expect("the response did not end")
        .unwrap();
        let split = response.windows(4).position(|w| w == b"\r\n\r\n").unwrap();
        let headers = String::from_utf8(response[..split].to_vec()).unwrap();
        (headers.to_lowercase(), response[split + 4..].to_vec())
    }

    async fn get(url: &str, range: Option<&str>) -> (String, Vec<u8>) {
        read(send(url, "GET", range).await).await
    }

    #[test]
    fn finds_the_pieces_of_a_file() {
        let file = torrent_file(Path::new(""));
        assert_eq!(file.pieces(), 2..13);
        assert_eq!(file.pieces_of(0..500), 2..3);
        assert_eq!(file.pieces_of(0..501), 2..4);
        assert_eq!(file.pieces_of(10_249..99_999), 12..13);
        assert!(file.pieces_of(10_250..99_999).is_empty());
        assert_eq!(file.piece_end(2), 500);
        assert_eq!(file.piece_end(3), 1500);
        assert_eq!(file.piece_end(12), 10_250);
    }

    #[test]
    fn understands_ranges() {
        use RequestedRange::*;
        for (header, expected) in [
            (None, Whole),
            (Some("bytes=0-"), Part(0..100)),
            (Some("bytes=10-19"), Part(10..20)),
            (Some("bytes=90-500"), Part(90..100)),
            (Some("bytes=-10"), Part(90..100)),
            (Some("bytes=-500"), Part(0..100)),
            (Some("bytes=100-"), Invalid),
            (Some("bytes=-0"), Invalid),
            (Some("bytes=0-18446744073709551615"), Part(0..100)),
            (Some("bytes=20-10"), Whole),
            (Some("bytes=0-1,5-6"), Whole),
            (Some("items=0-1"), Whole),
            (Some("bytes=x-1"), Whole),
        ] {
            assert_eq!(parse_range(header, 100), expected, "{header:?}");
        }
    }

    #[tokio::test]
    async fn asks_for_the_start_and_the_end_first() {
        let s = setup("start.mkv").await;
        let prioritized = s.torrent.prioritized.lock().unwrap().clone();
        assert_eq!(prioritized.first(), Some(&2));
        assert!(prioritized.contains(&12));
    }

    #[tokio::test]
    async fn sends_the_whole_file_or_a_part() {
        let s = setup("whole.mkv").await;
        s.torrent.download(2..13);

        let (headers, body) = get(&s.url, None).await;
        assert!(headers.starts_with("http/1.1 200"), "{headers}");
        assert!(headers.contains("content-type: video/x-matroska"));
        assert!(headers.contains("accept-ranges: bytes"));
        assert!(headers.contains("content-length: 10250"));
        assert_eq!(body, s.content);

        let (headers, body) = get(&s.url, Some("bytes=400-5000")).await;
        assert!(headers.starts_with("http/1.1 206"), "{headers}");
        assert!(headers.contains("content-range: bytes 400-5000/10250"));
        assert_eq!(body, s.content[400..=5000]);

        let (headers, body) = get(&s.url, Some("bytes=99999-")).await;
        assert!(headers.starts_with("http/1.1 416"), "{headers}");
        assert!(headers.contains("content-range: bytes */10250"));
        assert!(body.is_empty());

        let (headers, body) = read(send(&s.url, "HEAD", None).await).await;
        assert!(headers.contains("content-length: 10250"));
        assert!(body.is_empty());
    }

    #[tokio::test]
    async fn waits_for_missing_pieces_and_never_sends_them_early() {
        let s = setup("wait.mkv").await;
        s.torrent.download(2..4); // the first 1500 bytes

        let mut connection = send(&s.url, "GET", None).await;
        let mut received = Vec::new();
        _ = timeout(
            Duration::from_millis(700),
            connection.read_to_end(&mut received),
        )
        .await;
        let split = received.windows(4).position(|w| w == b"\r\n\r\n").unwrap();
        assert_eq!(received[split + 4..], s.content[..1500]);

        s.torrent.download(4..13);
        timeout(
            Duration::from_secs(5),
            connection.read_to_end(&mut received),
        )
        .await
        .expect("the rest did not arrive")
        .unwrap();
        assert_eq!(received[split + 4..], s.content);
    }

    #[tokio::test]
    async fn a_jump_does_not_wait_for_what_is_before_it() {
        let s = setup("jump.mkv").await;
        s.torrent.download(11..13);
        let (_, body) = get(&s.url, Some("bytes=8500-")).await;
        assert_eq!(body, s.content[8500..]);
    }

    #[tokio::test]
    async fn releases_the_pieces_when_the_player_disconnects() {
        let s = setup("release.mkv").await;
        let connection = send(&s.url, "GET", Some("bytes=1500-")).await;
        sleep(Duration::from_millis(300)).await;
        drop(connection);

        assert_eq!(s.torrent.wait_for_release().await, Vec::from_iter(4..13));
    }

    #[tokio::test]
    async fn a_closed_connection_leaves_the_pieces_of_another_one_alone() {
        let s = setup("overlap.mkv").await;
        let first = send(&s.url, "GET", Some("bytes=1500-")).await;
        sleep(Duration::from_millis(300)).await;
        let _second = send(&s.url, "GET", Some("bytes=5500-")).await;
        sleep(Duration::from_millis(300)).await;
        drop(first);

        assert_eq!(s.torrent.wait_for_release().await, Vec::from_iter(4..8));
    }

    #[tokio::test]
    async fn a_file_keeps_its_address_while_it_is_downloading() {
        let s = setup("again.mkv").await;
        let open = || s.server.open("hash", s.file(), s.torrent.clone());
        assert_eq!(open().await.unwrap(), s.url);

        // the torrent may be added again, and is not complete then
        s.server.torrent_removed("hash", false, |_| Vec::new());
        assert_ne!(open().await.unwrap(), s.url);
    }

    #[tokio::test]
    async fn a_torrent_that_is_gone_cannot_be_opened() {
        let s = setup("gone.mkv").await;
        s.torrent.removed.store(true, Ordering::Relaxed);
        let result = s.server.open("other", s.file(), s.torrent.clone()).await;
        assert_eq!(result.unwrap_err().kind(), ErrorKind::NotFound);
        assert_eq!(lock(&s.server.inner.streams).len(), 1);
    }

    #[tokio::test]
    async fn only_serves_the_secret_address() {
        let s = setup("secret.mkv").await;
        let host = s.url["http://".len()..].split('/').next().unwrap();
        for path in ["", "wrong/secret.mkv", "../secret.mkv"] {
            let (headers, _) = get(&format!("http://{host}/{path}"), None).await;
            assert!(headers.starts_with("http/1.1 404"), "{path}: {headers}");
        }
        let (headers, _) = read(send(&s.url, "POST", None).await).await;
        assert!(headers.starts_with("http/1.1 405"), "{headers}");
    }

    #[tokio::test]
    async fn a_removed_torrent_only_keeps_streams_of_complete_files() {
        let s = setup("removed.mkv").await;
        s.torrent.download(2..13);
        s.server
            .torrent_removed("other", true, |pieces| pieces.collect());
        s.server
            .torrent_removed("hash", false, |pieces| s.torrent.missing_now(pieces));
        s.torrent.removed.store(true, Ordering::Relaxed);
        let (_, body) = get(&s.url, None).await;
        assert_eq!(body, s.content);

        for (deletes_files, downloaded) in [(false, 2..5), (true, 2..13)] {
            let s = setup("cancelled.mkv").await;
            s.torrent.download(downloaded);
            s.server.torrent_removed("hash", deletes_files, |pieces| {
                s.torrent.missing_now(pieces)
            });
            let (headers, _) = get(&s.url, None).await;
            assert!(headers.starts_with("http/1.1 404"), "{headers}");
        }
    }

    #[tokio::test]
    async fn a_deleted_file_is_not_served_any_more() {
        let s = setup("deleted.mkv").await;
        s.torrent.download(2..13);
        s.server.torrent_removed("hash", false, |_| Vec::new());
        s.server.file_deleted(Path::new("other"));
        assert!(get(&s.url, None).await.0.starts_with("http/1.1 200"));
        s.server.file_deleted(&s.path);
        assert!(get(&s.url, None).await.0.starts_with("http/1.1 404"));
    }

    #[tokio::test]
    async fn cancelling_ends_a_running_response() {
        let s = setup("cancel.mkv").await;
        let connection = send(&s.url, "GET", None).await;
        sleep(Duration::from_millis(300)).await;
        s.server
            .torrent_removed("hash", true, |pieces| pieces.collect());
        let (_, body) = read(connection).await;
        assert!(body.is_empty());
    }
}
