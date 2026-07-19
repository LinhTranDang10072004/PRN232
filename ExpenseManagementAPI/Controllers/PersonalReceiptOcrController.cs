using ExpenseManagementAPI.Services.Interface;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace ExpenseManagementAPI.Controllers
{
    [Authorize(Roles = "User")]
    [ApiController]
    [Route("api/personal/expenses")]
    public class PersonalReceiptOcrController : ControllerBase
    {
        private readonly IReceiptOcrService _ocr;

        public PersonalReceiptOcrController(IReceiptOcrService ocr) => _ocr = ocr;

        /// <summary>Quét ảnh hóa đơn bằng AI OCR và trả về dữ liệu gợi ý điền form chi tiêu.</summary>
        [HttpPost("scan-receipt")]
        [RequestSizeLimit(10 * 1024 * 1024)]
        [Consumes("multipart/form-data")]
        public async Task<IActionResult> ScanReceipt(IFormFile? file, CancellationToken ct)
        {
            if (file == null || file.Length == 0)
                return BadRequest(new { message = "Vui lòng chọn ảnh hóa đơn." });

            await using var stream = file.OpenReadStream();
            var (ok, data, error) = await _ocr.ScanAsync(stream, file.ContentType, file.FileName, ct);
            return ok ? Ok(data) : BadRequest(new { message = error });
        }
    }
}
