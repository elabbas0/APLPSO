namespace APLWEB.Server.Models
{
    public static class TeamBranding
    {
        public static string NormalizeAbbreviation(string? rawValue, string? fallbackName = null)
        {
            var normalized = NormalizeToken(rawValue);
            if (!string.IsNullOrWhiteSpace(normalized))
            {
                return normalized;
            }

            var words = (fallbackName ?? string.Empty)
                .Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Select(word => NormalizeToken(word, 1))
                .Where(token => !string.IsNullOrWhiteSpace(token))
                .ToList();

            var initials = string.Concat(words).Trim().ToUpperInvariant();
            if (!string.IsNullOrWhiteSpace(initials))
            {
                return initials[..Math.Min(5, initials.Length)];
            }

            return NormalizeToken(fallbackName) switch
            {
                { Length: > 0 } compact => compact,
                _ => "TEAM"
            };
        }

        private static string NormalizeToken(string? value, int maxLength = 5)
        {
            if (string.IsNullOrWhiteSpace(value))
            {
                return string.Empty;
            }

            var filtered = new string(value
                .Where(char.IsLetterOrDigit)
                .ToArray())
                .Trim()
                .ToUpperInvariant();

            return filtered[..Math.Min(maxLength, filtered.Length)];
        }
    }
}
