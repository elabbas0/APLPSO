export const publicConfig = {
  gaMeasurementId: (import.meta.env.VITE_GA_MEASUREMENT_ID ?? "").trim(),
  discordUrl: (import.meta.env.VITE_DISCORD_URL ?? "").trim(),
  youtubeUrl: (import.meta.env.VITE_YOUTUBE_URL ?? "").trim(),
  instagramUrl: (import.meta.env.VITE_INSTAGRAM_URL ?? "").trim(),
};
