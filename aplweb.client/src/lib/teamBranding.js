export function deriveTeamAbbreviation(name = "") {
  const words = String(name)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => String(word).replace(/[^A-Za-z0-9]/g, "").charAt(0))
    .filter(Boolean);

  const initials = words.join("").toUpperCase().slice(0, 5);
  if (initials) {
    return initials;
  }

  const compact = String(name).replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  return compact.slice(0, 5) || "TEAM";
}

export function sanitizeTeamAbbreviationInput(value = "") {
  return String(value).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);
}

export function normalizeTeamAbbreviation(value = "", fallbackName = "") {
  const cleaned = sanitizeTeamAbbreviationInput(value);
  return cleaned || deriveTeamAbbreviation(fallbackName);
}

export function getTeamMark(teamLike, fallbackName = "") {
  if (typeof teamLike === "object" && teamLike !== null) {
    return normalizeTeamAbbreviation(
      teamLike.teamAbbreviation ?? teamLike.abbreviation ?? "",
      teamLike.teamName ?? teamLike.name ?? fallbackName
    );
  }

  return normalizeTeamAbbreviation("", typeof teamLike === "string" ? teamLike : fallbackName);
}
