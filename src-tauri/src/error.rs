use std::error::Error;

#[derive(Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ErrorKind {
    Generic,
    OperationCancelled,
}

#[derive(Debug, serde::Serialize)]
pub struct AniwariError {
    message: String,
    cause: Option<String>,
    kind: ErrorKind,
}

impl From<&str> for AniwariError {
    fn from(message: &str) -> Self {
        AniwariError::new(message)
    }
}
impl From<String> for AniwariError {
    fn from(message: String) -> Self {
        AniwariError::new(&message)
    }
}

impl AniwariError {
    pub fn new(message: &str) -> Self {
        AniwariError {
            message: message.to_string(),
            cause: None,
            kind: ErrorKind::Generic,
        }
    }

    pub fn operation_cancelled() -> Self {
        AniwariError::new("Operation cancelled").kind(ErrorKind::OperationCancelled)
    }

    pub fn with_cause(mut self, cause: &dyn Error) -> Self {
        self.cause = Some(cause.to_string());
        self
    }

    pub fn kind(mut self, kind: ErrorKind) -> Self {
        self.kind = kind;
        self
    }
}
