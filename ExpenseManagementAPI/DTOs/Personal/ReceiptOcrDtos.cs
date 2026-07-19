namespace ExpenseManagementAPI.DTOs.Personal
{
    public class ReceiptOcrResponse
    {
        public bool Success { get; set; }
        public string? Message { get; set; }
        public string? Title { get; set; }
        public string? Description { get; set; }
        public decimal? Amount { get; set; }
        public DateTime? ExpenseDate { get; set; }
        public string? Merchant { get; set; }
        public string? SuggestedCategory { get; set; }
        public string? RawText { get; set; }
    }
}
