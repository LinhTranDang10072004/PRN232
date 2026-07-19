using ExpenseManagementAPI.DTOs.Personal;

namespace ExpenseManagementAPI.Services.Interface
{
    public interface IReceiptOcrService
    {
        Task<(bool Ok, ReceiptOcrResponse? Data, string? Error)> ScanAsync(
            Stream imageStream, string contentType, string? fileName, CancellationToken ct = default);
    }
}
