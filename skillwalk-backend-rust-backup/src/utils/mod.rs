use rust_decimal::Decimal;
use rust_xlsxwriter::{Format, Workbook};
use serde::{Deserialize, Serialize};
use utoipa::{IntoParams, ToSchema};

use crate::errors::{AppError, AppResult};

#[derive(Debug, Serialize, ToSchema)]
pub struct ApiResponse<T: Serialize> {
    pub success: bool,
    pub data: T,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

impl<T: Serialize> ApiResponse<T> {
    pub fn ok(data: T) -> Self {
        Self {
            success: true,
            data,
            message: None,
        }
    }

    pub fn with_message(data: T, message: impl Into<String>) -> Self {
        Self {
            success: true,
            data,
            message: Some(message.into()),
        }
    }
}

#[derive(Debug, Deserialize, IntoParams)]
pub struct PaginationParams {
    pub page: Option<i64>,
    pub per_page: Option<i64>,
}

impl PaginationParams {
    pub fn normalized(&self) -> (i64, i64, i64) {
        let page = self.page.unwrap_or(1).max(1);
        let per_page = self.per_page.unwrap_or(20).clamp(1, 100);
        let offset = (page - 1) * per_page;
        (page, per_page, offset)
    }
}

#[derive(Debug, Serialize, ToSchema)]
pub struct PaginationMeta {
    pub page: i64,
    pub per_page: i64,
    pub total: i64,
    pub total_pages: i64,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct PaginatedData<T: Serialize> {
    pub items: Vec<T>,
    pub pagination: PaginationMeta,
}

impl<T: Serialize> PaginatedData<T> {
    pub fn new(items: Vec<T>, page: i64, per_page: i64, total: i64) -> Self {
        let total_pages = if total == 0 {
            1
        } else {
            (total + per_page - 1) / per_page
        };
        Self {
            items,
            pagination: PaginationMeta {
                page,
                per_page,
                total,
                total_pages,
            },
        }
    }
}

pub fn make_slug(input: &str) -> String {
    slug::slugify(input)
}

pub fn round_money(value: Decimal) -> Decimal {
    value.round_dp(2)
}

pub fn generate_xlsx_bytes(
    sheet_name: &str,
    headers: &[&str],
    rows: &[Vec<String>],
) -> AppResult<Vec<u8>> {
    let mut workbook = Workbook::new();
    let worksheet = workbook.add_worksheet();
    worksheet
        .set_name(sheet_name)
        .map_err(|e| AppError::Internal(format!("Excel worksheet error: {e}")))?;

    let header_format = Format::new().set_bold();
    for (col, h) in headers.iter().enumerate() {
        worksheet
            .write_string_with_format(0, col as u16, *h, &header_format)
            .map_err(|e| AppError::Internal(format!("Excel header write error: {e}")))?;
    }

    for (row_idx, row) in rows.iter().enumerate() {
        for (col_idx, cell) in row.iter().enumerate() {
            worksheet
                .write_string((row_idx + 1) as u32, col_idx as u16, cell)
                .map_err(|e| AppError::Internal(format!("Excel cell write error: {e}")))?;
        }
    }

    workbook
        .save_to_buffer()
        .map_err(|e| AppError::Internal(format!("Excel save error: {e}")))
}

/// Generates a clean, standards-compliant PDF 1.4 report document in pure Rust
/// without native font library dependencies.
pub fn generate_pdf_bytes(title: &str, headers: &[&str], rows: &[Vec<String>]) -> Vec<u8> {
    let mut lines: Vec<String> = Vec::new();
    lines.push(format!("SKILLWALK PLATFORM REPORT - {title}"));
    lines.push("=".repeat(78));
    lines.push(headers.join(" | "));
    lines.push("-".repeat(78));

    for row in rows.iter().take(42) {
        let joined = row
            .iter()
            .map(|c| c.replace('\n', " "))
            .collect::<Vec<_>>()
            .join(" | ");
        let truncated = if joined.len() > 96 {
            format!("{}...", &joined[..93])
        } else {
            joined
        };
        lines.push(truncated);
    }

    if rows.len() > 42 {
        lines.push(format!("... ({} additional rows; export Excel for full dataset)", rows.len() - 42));
    }

    let escape_pdf = |s: &str| -> String {
        s.replace('\\', "\\\\")
            .replace('(', "\\(")
            .replace(')', "\\)")
            .chars()
            .filter(|c| c.is_ascii())
            .collect()
    };

    let mut content_stream = String::from("BT\n/F1 10 Tf\n40 760 Td\n14 TL\n");
    for (idx, line) in lines.iter().enumerate() {
        let safe = escape_pdf(line);
        if idx == 0 {
            content_stream.push_str(&format!("({safe}) Tj\n"));
        } else {
            content_stream.push_str(&format!("T* ({safe}) Tj\n"));
        }
    }
    content_stream.push_str("ET\n");

    let mut pdf = Vec::<u8>::new();
    pdf.extend_from_slice(b"%PDF-1.4\n");

    let mut offsets: Vec<usize> = Vec::new();
    let mut push_obj = |id: usize, body: &str| {
        offsets.push(pdf.len());
        pdf.extend_from_slice(format!("{id} 0 obj\n{body}\nendobj\n").as_bytes());
    };

    push_obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
    push_obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
    push_obj(
        3,
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    );
    push_obj(
        4,
        &format!(
            "<< /Length {} >>\nstream\n{}endstream",
            content_stream.len(),
            content_stream
        ),
    );
    push_obj(
        5,
        "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
    );

    let xref_offset = pdf.len();
    pdf.extend_from_slice(format!("xref\n0 {}\n", offsets.len() + 1).as_bytes());
    pdf.extend_from_slice(b"0000000000 65535 f \n");
    for off in &offsets {
        pdf.extend_from_slice(format!("{off:010} 00000 n \n").as_bytes());
    }
    pdf.extend_from_slice(
        format!(
            "trailer\n<< /Size {} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n",
            offsets.len() + 1
        )
        .as_bytes(),
    );
    pdf
}
