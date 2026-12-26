use crate::error::{CbxError, Result};
use std::fs::File;
use std::io::Write;
use std::path::Path;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

/// Write rendered page images into a standard static `.cbz` archive.
pub fn write_images_to_cbz(pages: &[(String, Vec<u8>)], output_path: &Path) -> Result<()> {
    if pages.is_empty() {
        return Err(CbxError::InvalidFormat(
            "Cannot export empty CBZ archive".to_string(),
        ));
    }
    if let Some(parent) = output_path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }
    let file = File::create(output_path)?;
    let mut zip = ZipWriter::new(file);
    let stored = SimpleFileOptions::default().compression_method(CompressionMethod::Stored);
    for (filename, bytes) in pages {
        zip.start_file(filename, stored)?;
        zip.write_all(bytes)?;
    }
    zip.finish()?;
    Ok(())
}

fn escape_pdf_string(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for c in input.chars() {
        match c {
            '(' => out.push_str("\\("),
            ')' => out.push_str("\\)"),
            '\\' => out.push_str("\\\\"),
            c if c.is_ascii() && !c.is_control() => out.push(c),
            _ => out.push('?'),
        }
    }
    out
}

/// Pure-Rust PDF 1.4 writer that embeds each JPEG page `(width_px, height_px, jpeg_bytes)`
/// as a full-bleed `/DCTDecode` Image XObject with exact cross-reference offsets.
pub fn write_jpeg_pages_to_pdf(
    pages: &[(u32, u32, Vec<u8>)],
    title: &str,
    output_path: &Path,
) -> Result<()> {
    if pages.is_empty() {
        return Err(CbxError::InvalidFormat(
            "Cannot export empty PDF document".to_string(),
        ));
    }
    if let Some(parent) = output_path.parent() {
        if !parent.as_os_str().is_empty() {
            std::fs::create_dir_all(parent)?;
        }
    }

    // Object numbering:
    // 1 = Catalog
    // 2 = Pages
    // 3 = Info
    // For page i (0..n):
    //   img_obj = 4 + i * 3
    //   content_obj = 5 + i * 3
    //   page_obj = 6 + i * 3
    let total_objs = 3 + pages.len() * 3;
    let mut buf: Vec<u8> = Vec::new();
    let mut offsets: Vec<usize> = vec![0; total_objs + 1];

    buf.extend_from_slice(b"%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");

    // Obj 1: Catalog
    offsets[1] = buf.len();
    buf.extend_from_slice(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");

    // Obj 2: Pages
    offsets[2] = buf.len();
    let kids: String = (0..pages.len())
        .map(|i| format!("{} 0 R", 6 + i * 3))
        .collect::<Vec<_>>()
        .join(" ");
    let pages_dict = format!(
        "2 0 obj\n<< /Type /Pages /Kids [ {kids} ] /Count {} >>\nendobj\n",
        pages.len()
    );
    buf.extend_from_slice(pages_dict.as_bytes());

    // Obj 3: Info
    offsets[3] = buf.len();
    let info_dict = format!(
        "3 0 obj\n<< /Title ({}) /Producer (CBX Reader v1.0) >>\nendobj\n",
        escape_pdf_string(title)
    );
    buf.extend_from_slice(info_dict.as_bytes());

    for (i, (w_px, h_px, jpeg)) in pages.iter().enumerate() {
        let img_id = 4 + i * 3;
        let content_id = 5 + i * 3;
        let page_id = 6 + i * 3;

        // Scale to 72 DPI points keeping exact aspect ratio (max width 595 pt ~ A4 width)
        let w_pt = (*w_px as f64).max(1.0) * 0.5;
        let h_pt = (*h_px as f64).max(1.0) * 0.5;

        // Image XObject
        offsets[img_id] = buf.len();
        let img_header = format!(
            "{img_id} 0 obj\n<< /Type /XObject /Subtype /Image /Width {w_px} /Height {h_px} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length {} >>\nstream\n",
            jpeg.len()
        );
        buf.extend_from_slice(img_header.as_bytes());
        buf.extend_from_slice(jpeg);
        buf.extend_from_slice(b"\nendstream\nendobj\n");

        // Content stream placing image full-page
        offsets[content_id] = buf.len();
        let draw_cmd = format!("q\n{w_pt:.2} 0 0 {h_pt:.2} 0 0 cm\n/Im0 Do\nQ\n");
        let content_obj = format!(
            "{content_id} 0 obj\n<< /Length {} >>\nstream\n{draw_cmd}endstream\nendobj\n",
            draw_cmd.len()
        );
        buf.extend_from_slice(content_obj.as_bytes());

        // Page object
        offsets[page_id] = buf.len();
        let page_obj = format!(
            "{page_id} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [ 0 0 {w_pt:.2} {h_pt:.2} ] /Resources << /XObject << /Im0 {img_id} 0 R >> >> /Contents {content_id} 0 R >>\nendobj\n"
        );
        buf.extend_from_slice(page_obj.as_bytes());
    }

    let xref_offset = buf.len();
    let xref_header = format!("xref\n0 {}\n0000000000 65535 f \n", total_objs + 1);
    buf.extend_from_slice(xref_header.as_bytes());
    for off in offsets.iter().skip(1) {
        let line = format!("{off:010} 00000 n \n");
        buf.extend_from_slice(line.as_bytes());
    }

    let trailer = format!(
        "trailer\n<< /Size {} /Root 1 0 R /Info 3 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n",
        total_objs + 1
    );
    buf.extend_from_slice(trailer.as_bytes());

    let mut file = File::create(output_path)?;
    file.write_all(&buf)?;
    Ok(())
}
