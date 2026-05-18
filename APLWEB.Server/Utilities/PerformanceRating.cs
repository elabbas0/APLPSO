using APLWEB.Server.Models;

namespace APLWEB.Server.Utilities
{
    public static class PerformanceRating
    {
        private const double OverallRatingWeight = 0.05;
        private const double ScoreWeight = 0.95;

        public static double NormalizeScore(int score)
        {
            return ScoreCurve(score);
        }

        public static double FromValues(int? overallRating, int score)
        {
            var normalizedScore = NormalizeScore(score);

            if (!overallRating.HasValue)
            {
                return normalizedScore;
            }

            return Math.Round(
                Math.Clamp((overallRating.Value * OverallRatingWeight) + (normalizedScore * ScoreWeight), 0, 100),
                1);
        }

        public static double FromStats(PlayerStats playerStats)
        {
            var baseRating = FromValues(playerStats.OverallRating, playerStats.Score);
            var impactBonus = CalculateImpactBonus(playerStats);
            var penalty = CalculateNegativePenalty(playerStats);

            return Math.Round(Math.Clamp(baseRating + impactBonus - penalty, 0, 99), 1);
        }

        public static double? AveragePlayerStatsOrNull(IEnumerable<PlayerStats> stats)
        {
            var statList = stats.ToList();
            if (statList.Count == 0)
            {
                return null;
            }

            return Math.Round(statList.Average(FromStats), 1);
        }

        public static double? AverageOrNull<T>(IEnumerable<T> items, Func<T, int?> overallRatingSelector, Func<T, int> scoreSelector)
        {
            var itemList = items.ToList();
            if (itemList.Count == 0)
            {
                return null;
            }

            return Math.Round(itemList.Average(item => FromValues(overallRatingSelector(item), scoreSelector(item))), 1);
        }

        private static double ScoreCurve(int score)
        {
            var clampedScore = Math.Max(0, score);
            var bands = new (int Score, double Rating)[]
            {
                (0, 20),
                (250, 40),
                (400, 55),
                (550, 70),
                (700, 84),
                (850, 93),
                (1000, 99)
            };

            if (clampedScore >= bands[^1].Score)
            {
                return bands[^1].Rating;
            }

            for (var index = 1; index < bands.Length; index += 1)
            {
                var lower = bands[index - 1];
                var upper = bands[index];

                if (clampedScore <= upper.Score)
                {
                    var progress = (double)(clampedScore - lower.Score) / (upper.Score - lower.Score);
                    return Math.Round(lower.Rating + ((upper.Rating - lower.Rating) * progress), 1);
                }
            }

            return bands[^1].Rating;
        }

        private static double CalculateImpactBonus(PlayerStats playerStats)
        {
            var position = NormalizePosition(playerStats.Position);
            var bonus = 0.0;

            bonus += Math.Min(playerStats.Goals * 2.2, 8.8);
            bonus += Math.Min(playerStats.Assists * 2.0, 8.0);
            bonus += Math.Min(playerStats.KeyPasses * 0.9, 5.4);
            bonus += Math.Min(playerStats.ShotsOnTarget * 0.5, 3.0);

            if (position is "CM" or "LB" or "RB")
            {
                bonus += Math.Min(playerStats.Tackles * 0.25, 4.0);
                bonus += Math.Min(playerStats.KeyTackles * 0.8, 4.0);
                bonus += Math.Min(playerStats.Interceptions * 0.45, 4.0);
                bonus += Math.Min(playerStats.KeyInterceptions * 1.0, 4.0);
            }

            if (position is "LB" or "RB")
            {
                bonus += Math.Min(playerStats.Tackles * 0.15, 2.5);
                bonus += Math.Min(playerStats.Interceptions * 0.3, 2.5);
            }

            if (position is "GK")
            {
                bonus += Math.Min((playerStats.GKSaves ?? 0) * 2.0, 12.0);
                bonus += Math.Min((playerStats.GKCatches ?? 0) * 1.0, 5.0);
            }

            return Math.Min(bonus, 12.0);
        }

        private static double CalculateNegativePenalty(PlayerStats playerStats)
        {
            var position = NormalizePosition(playerStats.Position);
            var threshold = position switch
            {
                "GK" => 5,
                "LB" or "RB" => 7,
                "CM" => 10,
                _ => 8
            };

            return Math.Min(Math.Max(0, playerStats.PossessionsLost - threshold) * 0.35, 6.0);
        }

        private static string NormalizePosition(string position)
        {
            var normalized = (position ?? string.Empty).Trim().ToUpperInvariant();

            return normalized switch
            {
                "LWB" => "LB",
                "RWB" => "RB",
                "CDM" or "CAM" => "CM",
                "LM" => "LW",
                "RM" => "RW",
                _ => normalized
            };
        }
    }
}
