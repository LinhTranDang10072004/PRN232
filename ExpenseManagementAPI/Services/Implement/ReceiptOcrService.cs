using System.Globalization;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using ExpenseManagementAPI.DTOs.Personal;
using ExpenseManagementAPI.Services.Interface;

namespace ExpenseManagementAPI.Services.Implement
{
    public class ReceiptOcrService : IReceiptOcrService
    {
        private static readonly HashSet<string> AllowedTypes = new(StringComparer.OrdinalIgnoreCase)
        {
            "image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"
        };

        private const long MaxBytes = 8 * 1024 * 1024; // 8 MB

        private readonly IHttpClientFactory _httpClientFactory;
        private readonly IConfiguration _configuration;
        private readonly ILogger<ReceiptOcrService> _logger;

        public ReceiptOcrService(
            IHttpClientFactory httpClientFactory,
            IConfiguration configuration,
            ILogger<ReceiptOcrService> logger)
        {
            _httpClientFactory = httpClientFactory;
            _configuration = configuration;
            _logger = logger;
        }

        public async Task<(bool Ok, ReceiptOcrResponse? Data, string? Error)> ScanAsync(
            Stream imageStream, string contentType, string? fileName, CancellationToken ct = default)
        {
            if (string.IsNullOrWhiteSpace(contentType) || !AllowedTypes.Contains(contentType))
                return (false, null, "Chỉ hỗ trợ ảnh JPEG, PNG, WebP hoặc GIF.");

            await using var ms = new MemoryStream();
            await imageStream.CopyToAsync(ms, ct);
            if (ms.Length == 0)
                return (false, null, "File ảnh trống.");
            if (ms.Length > MaxBytes)
                return (false, null, "Ảnh quá lớn (tối đa 8 MB).");

            var apiKey = _configuration["ReceiptOcr:ApiKey"];
            if (string.IsNullOrWhiteSpace(apiKey) || apiKey.Contains("YOUR_", StringComparison.OrdinalIgnoreCase))
                return (false, null, "Chưa cấu hình ReceiptOcr:ApiKey (Gemini). Thêm key vào appsettings hoặc User Secrets.");

            var model = _configuration["ReceiptOcr:Model"] ?? "gemini-3-flash-preview";
            var mime = NormalizeMime(contentType, fileName);
            var base64 = Convert.ToBase64String(ms.ToArray());

            var prompt = """
                Bạn là trợ lý đọc hóa đơn / biên lai chi tiêu tiếng Việt hoặc tiếng Anh.
                Phân tích ảnh và trả về ĐÚNG một JSON object (không markdown, không giải thích) với các trường:
                {
                  "title": "tiêu đề ngắn gọn cho khoản chi (tối đa 80 ký tự)",
                  "description": "mô tả ngắn hoặc danh sách món chính (có thể null)",
                  "amount": số tiền tổng phải trả (số, không dấu phẩy),
                  "expenseDate": "yyyy-MM-dd hoặc null nếu không rõ",
                  "merchant": "tên cửa hàng / nhà cung cấp hoặc null",
                  "suggestedCategory": "gợi ý danh mục tiếng Việt ngắn (Ăn uống, Đi lại, Mua sắm, Hóa đơn, Giải trí, Sức khỏe, Khác) hoặc null",
                  "rawText": "tóm tắt text chính trên hóa đơn (ngắn)"
                }
                Chỉ lấy tổng thanh toán cuối cùng (TOTAL / Thành tiền / Tổng cộng), không lấy tiền thừa hay tạm tính.
                Nếu không đọc được amount thì để null.
                """;

            var body = new
            {
                contents = new[]
                {
                    new
                    {
                        parts = new object[]
                        {
                            new { text = prompt },
                            new
                            {
                                inline_data = new
                                {
                                    mime_type = mime,
                                    data = base64
                                }
                            }
                        }
                    }
                },
                generationConfig = new
                {
                    temperature = 0.1,
                    responseMimeType = "application/json"
                }
            };

            try
            {
                var client = _httpClientFactory.CreateClient("GeminiOcr");
                var url = $"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={apiKey}";
                using var request = new HttpRequestMessage(HttpMethod.Post, url)
                {
                    Content = new StringContent(JsonSerializer.Serialize(body), Encoding.UTF8, "application/json")
                };

                using var response = await client.SendAsync(request, ct);
                var responseText = await response.Content.ReadAsStringAsync(ct);

                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Gemini OCR failed: {Status} {Body}", response.StatusCode, Truncate(responseText));
                    var geminiError = TryReadGeminiError(responseText);
                    return (false, null, geminiError ?? "Không gọi được dịch vụ AI OCR. Kiểm tra ApiKey và Model.");
                }

                var parsed = ParseGeminiResponse(responseText);
                if (parsed == null)
                    return (false, null, "AI không trả về dữ liệu hợp lệ từ hóa đơn.");

                parsed.Success = true;
                parsed.Message = "Đã đọc hóa đơn. Kiểm tra và chỉnh sửa trước khi lưu.";
                return (true, parsed, null);
            }
            catch (TaskCanceledException)
            {
                return (false, null, "Hết thời gian chờ khi đọc hóa đơn.");
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "Receipt OCR error");
                return (false, null, "Lỗi khi xử lý OCR hóa đơn.");
            }
        }

        private static ReceiptOcrResponse? ParseGeminiResponse(string responseText)
        {
            using var doc = JsonDocument.Parse(responseText);
            if (!doc.RootElement.TryGetProperty("candidates", out var candidates) ||
                candidates.GetArrayLength() == 0)
                return null;

            var parts = candidates[0].GetProperty("content").GetProperty("parts");
            if (parts.GetArrayLength() == 0)
                return null;

            var text = parts[0].GetProperty("text").GetString();
            if (string.IsNullOrWhiteSpace(text))
                return null;

            text = StripCodeFence(text.Trim());
            using var payload = JsonDocument.Parse(text);
            var root = payload.RootElement;

            return new ReceiptOcrResponse
            {
                Title = GetString(root, "title"),
                Description = GetString(root, "description"),
                Amount = GetDecimal(root, "amount"),
                ExpenseDate = GetDate(root, "expenseDate"),
                Merchant = GetString(root, "merchant"),
                SuggestedCategory = GetString(root, "suggestedCategory"),
                RawText = GetString(root, "rawText")
            };
        }

        private static string? TryReadGeminiError(string body)
        {
            try
            {
                using var doc = JsonDocument.Parse(body);
                if (doc.RootElement.TryGetProperty("error", out var err) &&
                    err.TryGetProperty("message", out var msg))
                    return msg.GetString();
            }
            catch { /* ignore */ }
            return null;
        }

        private static string StripCodeFence(string text)
        {
            if (!text.StartsWith("```", StringComparison.Ordinal))
                return text;
            var match = Regex.Match(text, @"```(?:json)?\s*([\s\S]*?)```", RegexOptions.IgnoreCase);
            return match.Success ? match.Groups[1].Value.Trim() : text;
        }

        private static string? GetString(JsonElement root, string name)
        {
            if (!root.TryGetProperty(name, out var el) || el.ValueKind == JsonValueKind.Null)
                return null;
            var s = el.ValueKind == JsonValueKind.String ? el.GetString() : el.ToString();
            return string.IsNullOrWhiteSpace(s) ? null : s.Trim();
        }

        private static decimal? GetDecimal(JsonElement root, string name)
        {
            if (!root.TryGetProperty(name, out var el) || el.ValueKind == JsonValueKind.Null)
                return null;

            if (el.ValueKind == JsonValueKind.Number && el.TryGetDecimal(out var n))
                return n;

            if (el.ValueKind == JsonValueKind.String)
            {
                var s = el.GetString()?.Replace(",", "").Replace(" ", "").Trim();
                if (decimal.TryParse(s, NumberStyles.Any, CultureInfo.InvariantCulture, out var d))
                    return d;
            }

            return null;
        }

        private static DateTime? GetDate(JsonElement root, string name)
        {
            var s = GetString(root, name);
            if (string.IsNullOrWhiteSpace(s))
                return null;
            if (DateTime.TryParse(s, CultureInfo.InvariantCulture, DateTimeStyles.AssumeLocal, out var d))
                return d.Date;
            if (DateTime.TryParseExact(s, new[] { "yyyy-MM-dd", "dd/MM/yyyy", "dd-MM-yyyy" },
                    CultureInfo.InvariantCulture, DateTimeStyles.None, out d))
                return d.Date;
            return null;
        }

        private static string NormalizeMime(string contentType, string? fileName)
        {
            var mime = contentType.Split(';')[0].Trim().ToLowerInvariant();
            if (mime is "image/jpg")
                return "image/jpeg";
            if (mime.StartsWith("image/"))
                return mime;

            var ext = Path.GetExtension(fileName ?? "").ToLowerInvariant();
            return ext switch
            {
                ".png" => "image/png",
                ".webp" => "image/webp",
                ".gif" => "image/gif",
                _ => "image/jpeg"
            };
        }

        private static string Truncate(string s) =>
            s.Length <= 400 ? s : s[..400] + "...";
    }
}
