use std::error::Error;

#[derive(serde::Serialize)]
pub struct AniwariError {
    message: String,
    cause: Option<String>,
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
        }
    }

    pub fn with_cause(mut self, cause: &dyn Error) -> Self {
        self.cause = Some(cause.to_string());
        self
    }
}
