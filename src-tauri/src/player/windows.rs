use std::path::{Path, PathBuf};

use regex::Regex;

use windows::{
    Win32::{
        NetworkManagement::WindowsFirewall::NetworkIsolationGetAppContainerConfig,
        Security::{
            EqualSid, FreeSid, Isolation::DeriveAppContainerSidFromAppContainerName,
            SID_AND_ATTRIBUTES,
        },
        Storage::Packaging::Appx::{GetPackagePathByFullName, GetPackagesByPackageFamily},
        System::Com::{
            CLSCTX_LOCAL_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx,
            CoUninitialize,
        },
        UI::Shell::{
            ASSOCF_INIT_IGNOREUNKNOWN, ASSOCSTR, ASSOCSTR_APPID, ASSOCSTR_EXECUTABLE,
            ApplicationActivationManager, AssocQueryStringW, IApplicationActivationManager,
            IShellItem, IShellItemArray, SHCreateItemFromParsingName,
            SHCreateShellItemArrayFromShellItem,
        },
    },
    core::{HSTRING, PCWSTR, PWSTR},
};

use super::Player;
use crate::error::AniwariError;

pub fn default_player(video: &Path) -> Player {
    let Some(extension) = video.extension() else {
        return Player::Unknown;
    };
    let extension = HSTRING::from(format!(".{}", extension.to_string_lossy()));

    // some apps from the store have both, but such an executable cannot be
    // started
    if let Some(app_id) = association(&extension, ASSOCSTR_APPID)
        && app_id.contains('!')
    {
        return Player::StoreApp(app_id);
    }
    association(&extension, ASSOCSTR_EXECUTABLE)
        .filter(|path| Path::new(path).is_file())
        .map_or(Player::Unknown, Player::Program)
}

fn association(extension: &HSTRING, kind: ASSOCSTR) -> Option<String> {
    let mut buffer = [0u16; 1024];
    let mut length = buffer.len() as u32;
    unsafe {
        AssocQueryStringW(
            ASSOCF_INIT_IGNOREUNKNOWN,
            kind,
            extension,
            PCWSTR::null(),
            Some(PWSTR(buffer.as_mut_ptr())),
            &mut length,
        )
    }
    .ok()
    .ok()?;
    // the length includes the terminating zero
    let value = String::from_utf16_lossy(&buffer[..(length as usize).saturating_sub(1)]);
    (!value.is_empty()).then_some(value)
}

pub fn open_in_store_app(app_id: &str, playlist: &Path) -> Result<(), AniwariError> {
    let family = app_id.split('!').next().unwrap_or_default();
    if !is_exempt(family) && !is_unrestricted(app_id) {
        return Err(AniwariError::new(&format!(
            "Windows does not let your video player ({family}) play episodes that are still \
             downloading. Choose another player in the settings, or allow it by running this as \
             administrator: CheckNetIsolation LoopbackExempt -a -n=\"{family}\""
        )));
    }
    activate(app_id, playlist)
        .map_err(|err| AniwariError::new("Cannot open the video player.").with_cause(&err))
}

/// Whether the user lets the isolated app connect to servers on this computer.
fn is_exempt(family: &str) -> bool {
    unsafe {
        let Ok(sid) = DeriveAppContainerSidFromAppContainerName(&HSTRING::from(family)) else {
            return true;
        };
        let mut count = 0;
        let mut exceptions: *mut SID_AND_ATTRIBUTES = std::ptr::null_mut();
        // the short list is left to be freed with the process
        let result = NetworkIsolationGetAppContainerConfig(&mut count, &mut exceptions);
        let reachable = result != 0
            || (!exceptions.is_null()
                && std::slice::from_raw_parts(exceptions, count as usize)
                    .iter()
                    .any(|exception| EqualSid(exception.Sid, sid).is_ok()));
        FreeSid(sid);
        reachable
    }
}

/// Some apps from the store are ordinary desktop programs that are not isolated.
fn is_unrestricted(app_id: &str) -> bool {
    app_id
        .split_once('!')
        .and_then(|(family, id)| {
            let manifest = package_folder(family)?.join("AppxManifest.xml");
            let manifest = std::fs::read_to_string(manifest).ok()?;
            Some(declares_full_trust(&manifest, id))
        })
        .unwrap_or(false)
}

fn declares_full_trust(manifest: &str, id: &str) -> bool {
    let is_app = format!(r#"\sId\s*=\s*["']{}["']"#, regex::escape(id));
    let (Ok(app), Ok(is_app)) = (Regex::new(r"<Application\s[^>]*>"), Regex::new(&is_app)) else {
        return false;
    };
    app.find_iter(manifest)
        .map(|app| app.as_str())
        .filter(|app| is_app.is_match(app))
        .any(|app| app.contains("Windows.FullTrustApplication") || app.contains("mediumIL"))
}

/// Where the newest package of the family is installed.
fn package_folder(family: &str) -> Option<PathBuf> {
    let family = HSTRING::from(family);
    let (mut count, mut length) = (0, 0);
    unsafe {
        // the first call only finds out the sizes
        _ = GetPackagesByPackageFamily(&family, &mut count, None, &mut length, None);
        let mut names = vec![PWSTR::null(); count as usize];
        let mut buffer = vec![0u16; length as usize];
        GetPackagesByPackageFamily(
            &family,
            &mut count,
            Some(names.as_mut_ptr()),
            &mut length,
            Some(PWSTR(buffer.as_mut_ptr())),
        )
        .ok()
        .ok()?;
        let name = PCWSTR(names.last()?.0);

        let mut path = [0u16; 1024];
        let mut length = path.len() as u32;
        GetPackagePathByFullName(name, &mut length, Some(PWSTR(path.as_mut_ptr())))
            .ok()
            .ok()?;
        PCWSTR(path.as_ptr()).to_string().ok().map(PathBuf::from)
    }
}

fn activate(app_id: &str, playlist: &Path) -> windows::core::Result<()> {
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
        let result = (|| {
            let item: IShellItem = SHCreateItemFromParsingName(&HSTRING::from(playlist), None)?;
            let items: IShellItemArray = SHCreateShellItemArrayFromShellItem(&item)?;
            let manager: IApplicationActivationManager =
                CoCreateInstance(&ApplicationActivationManager, None, CLSCTX_LOCAL_SERVER)?;
            manager
                .ActivateForFile(&HSTRING::from(app_id), &items, &HSTRING::from("open"))
                .map(|_| ())
        })();
        CoUninitialize();
        result
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tells_desktop_programs_from_isolated_apps() {
        let manifest = r#"<Package><Applications>
            <Application Id="App" Executable="a.exe" EntryPoint="Screenbox.App"><x Id="Mpv"/></Application>
            <Application Id="Mpv" Executable="b.exe"
                EntryPoint="Windows.FullTrustApplication"></Application>
            <Application Id='Vlc' Executable="c.exe" uap10:TrustLevel="mediumIL"/>
        </Applications></Package>"#;
        assert!(!declares_full_trust(manifest, "App"));
        assert!(declares_full_trust(manifest, "Mpv"));
        assert!(declares_full_trust(manifest, "Vlc"));
        assert!(!declares_full_trust(manifest, "Other"));
    }

    #[test]
    fn a_package_that_is_not_installed_has_no_folder() {
        assert_eq!(package_folder("Aniwari.NoSuchApp_8wekyb3d8bbwe"), None);
    }
}
