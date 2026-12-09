use std::env;

#[derive(Debug, Clone)]
pub struct AppConfig {
    pub app_env: String,
    pub host: String,
    pub port: u16,
    pub database_url: String,
    pub database_max_connections: u32,
    pub jwt_access_secret: String,
    pub jwt_refresh_secret: String,
    pub jwt_access_ttl_minutes: i64,
    pub jwt_refresh_ttl_days: i64,
    pub cookie_secure: bool,
    pub cookie_domain: Option<String>,
    pub allowed_origins: Vec<String>,
    pub frontend_revalidate_url: Option<String>,
    pub frontend_revalidate_secret: Option<String>,
    pub upload_dir: String,
    pub max_upload_bytes: usize,
    pub bootstrap_admin_email: Option<String>,
    pub bootstrap_admin_password: Option<String>,
    pub bootstrap_admin_name: String,
}

impl AppConfig {
    pub fn from_env() -> Result<Self, String> {
        let app_env = env::var("APP_ENV").unwrap_or_else(|_| "development".to_string());
        let host = env::var("HOST").unwrap_or_else(|_| "0.0.0.0".to_string());
        let port = env::var("PORT")
            .unwrap_or_else(|_| "8080".to_string())
            .parse::<u16>()
            .map_err(|e| format!("Invalid PORT: {e}"))?;

        let database_url = env::var("DATABASE_URL")
            .map_err(|_| "DATABASE_URL environment variable is required".to_string())?;
        let database_max_connections = env::var("DATABASE_MAX_CONNECTIONS")
            .unwrap_or_else(|_| "20".to_string())
            .parse::<u32>()
            .unwrap_or(20);

        let jwt_access_secret = env::var("JWT_ACCESS_SECRET")
            .map_err(|_| "JWT_ACCESS_SECRET environment variable is required".to_string())?;
        let jwt_refresh_secret = env::var("JWT_REFRESH_SECRET")
            .map_err(|_| "JWT_REFRESH_SECRET environment variable is required".to_string())?;

        if app_env == "production" && (jwt_access_secret.len() < 32 || jwt_refresh_secret.len() < 32) {
            return Err("JWT secrets must be at least 32 characters in production".to_string());
        }

        let jwt_access_ttl_minutes = env::var("JWT_ACCESS_TTL_MINUTES")
            .unwrap_or_else(|_| "30".to_string())
            .parse::<i64>()
            .unwrap_or(30);
        let jwt_refresh_ttl_days = env::var("JWT_REFRESH_TTL_DAYS")
            .unwrap_or_else(|_| "7".to_string())
            .parse::<i64>()
            .unwrap_or(7);

        let cookie_secure = env::var("COOKIE_SECURE")
            .map(|v| v == "true" || v == "1")
            .unwrap_or(app_env == "production");
        let cookie_domain = env::var("COOKIE_DOMAIN")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let allowed_origins = env::var("ALLOWED_ORIGINS")
            .unwrap_or_else(|_| "http://localhost:3000".to_string())
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();

        let frontend_revalidate_url = env::var("FRONTEND_REVALIDATE_URL")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());
        let frontend_revalidate_secret = env::var("FRONTEND_REVALIDATE_SECRET")
            .ok()
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty());

        let upload_dir = env::var("UPLOAD_DIR").unwrap_or_else(|_| "./uploads".to_string());
        let max_upload_bytes = env::var("MAX_UPLOAD_BYTES")
            .unwrap_or_else(|_| "10485760".to_string())
            .parse::<usize>()
            .unwrap_or(10 * 1024 * 1024);

        Ok(Self {
            app_env,
            host,
            port,
            database_url,
            database_max_connections,
            jwt_access_secret,
            jwt_refresh_secret,
            jwt_access_ttl_minutes,
            jwt_refresh_ttl_days,
            cookie_secure,
            cookie_domain,
            allowed_origins,
            frontend_revalidate_url,
            frontend_revalidate_secret,
            upload_dir,
            max_upload_bytes,
            bootstrap_admin_email: env::var("BOOTSTRAP_ADMIN_EMAIL")
                .ok()
                .filter(|s| !s.trim().is_empty()),
            bootstrap_admin_password: env::var("BOOTSTRAP_ADMIN_PASSWORD")
                .ok()
                .filter(|s| !s.trim().is_empty()),
            bootstrap_admin_name: env::var("BOOTSTRAP_ADMIN_NAME")
                .unwrap_or_else(|_| "Skillwalk Super Admin".to_string()),
        })
    }
}
