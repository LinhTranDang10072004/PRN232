using System.ComponentModel.DataAnnotations;

namespace ExpenseManagementAPI.DTOs.Personal
{
    public class CreateBudgetRequest
    {
        [Required]
        public int CategoryId { get; set; }

        [Required]
        public int WalletId { get; set; }

        [Range(1, 12)]
        public int Month { get; set; }

        [Range(2000, 2100)]
        public int Year { get; set; }

        [Required]
        [Range(0.01, double.MaxValue)]
        public decimal LimitAmount { get; set; }

        [StringLength(255)]
        public string? Name { get; set; }
    }

    public class UpdateBudgetLimitRequest
    {
        [Required]
        [Range(0.01, double.MaxValue)]
        public decimal LimitAmount { get; set; }
    }

    public class BudgetResponse
    {
        public int Id { get; set; }
        public string Name { get; set; } = null!;
        public int? Month { get; set; }
        public int? Year { get; set; }
        public int? CategoryId { get; set; }
        public string? CategoryName { get; set; }
        public int? WalletId { get; set; }
        public string? WalletName { get; set; }
        public decimal LimitAmount { get; set; }
        public decimal CarryOverDebt { get; set; }
        public decimal SpentAmount { get; set; }
        public decimal RemainingAmount { get; set; }
        public bool IsExceeded { get; set; }
        public string? Status { get; set; }
    }

    public class BudgetLookupResponse
    {
        public bool Found { get; set; }
        public string? Message { get; set; }
        public int? BudgetId { get; set; }
        public int? BudgetDetailId { get; set; }
        public string? BudgetName { get; set; }
        public int Month { get; set; }
        public int Year { get; set; }
        public decimal LimitAmount { get; set; }
        public decimal CarryOverDebt { get; set; }
        public decimal EffectiveLimit { get; set; }
        public decimal SpentAmount { get; set; }
        public decimal RemainingAmount { get; set; }
        public bool IsExceeded { get; set; }
        public int WalletId { get; set; }
        public string? WalletName { get; set; }
        public decimal WalletBalance { get; set; }
        public bool BudgetRemainingNegative { get; set; }
        public bool WalletLessThanRemaining { get; set; }
    }
}
