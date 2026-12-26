use thiserror::Error;

#[derive(Debug, Error)]
pub enum CbxError {
    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("ZIP archive error: {0}")]
    Zip(#[from] zip::result::ZipError),

    #[error("JSON parse/serialize error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("YAML parse error: {0}")]
    Yaml(#[from] serde_yaml::Error),

    #[error("Unsafe or invalid asset path: {0}")]
    UnsafePath(String),

    #[error("Missing manifest (comic.json or comic.yaml) in {0}")]
    MissingManifest(String),

    #[error("Asset not found: {0}")]
    AssetNotFound(String),

    #[error("Locale not found: {0}")]
    LocaleNotFound(String),

    #[error("Invalid CBX format: {0}")]
    InvalidFormat(String),

    #[error("Validation failed with {0} error(s)")]
    ValidationFailed(usize),

    #[error("Invalid byte range requested: start={0}, total={1}")]
    InvalidRange(u64, u64),

    #[error("Refusing to overwrite existing files without --force: {}", .0.join(", "))]
    DestinationConflict(Vec<String>),

    #[error("Output path {0} cannot be placed inside the input project directory; choose an external path (e.g. ../output.cbx)")]
    OutputInsideInput(String),
}

pub type Result<T> = std::result::Result<T, CbxError>;
