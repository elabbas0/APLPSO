import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Aurora from "../components/Aurora";
import Navbar from "../components/Navbar";
import { getAuthHeaders, getStoredUser } from "../lib/auth";
import { formatTurkishDate, formatTurkishDateTime } from "../lib/time";

export default function ProfileSimplePage() {
  const { userId } = useParams();
  const currentUser = getStoredUser();
  const [profile, setProfile] = useState(null);
  const [activeStatsCategory, setActiveStatsCategory] = useState("attack");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [steamBusy, setSteamBusy] = useState(false);
  const [discordBusy, setDiscordBusy] = useState(false);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ username: "", avatarURL: "", cardImageURL: "", profileBio: "" });

  useEffect(() => {
    loadProfile();
  }, [userId]);

  useEffect(() => {
    const url = new URL(window.location.href);
    const steamStatus = url.searchParams.get("steam");
    const discordStatus = url.searchParams.get("discord");

    if (!steamStatus && !discordStatus) {
      return;
    }

    if (steamStatus === "linked" || discordStatus === "linked") {
      loadProfile();
    } else if (steamStatus) {
      setError("Steam account could not be linked. Make sure the Steam profile is public and try again.");
    } else if (discordStatus) {
      setError("Discord account could not be linked. Try signing in with Discord again.");
    }

    url.searchParams.delete("steam");
    url.searchParams.delete("hours");
    url.searchParams.delete("discord");
    url.searchParams.delete("discordUser");
    window.history.replaceState({}, "", url.toString());
  }, []);

  async function loadProfile() {
    setLoading(true);
    setError("");

    try {
      const profilePath = userId ? `/api/users/profile/${userId}` : "/api/users/profile";
      const res = await fetch(profilePath, { headers: getAuthHeaders() });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not load your profile.");

      setProfile(body);
      setForm({
        username: body.username ?? "",
        avatarURL: body.avatarURL ?? "",
        cardImageURL: body.cardImageURL ?? "",
        profileBio: body.profileBio ?? "",
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function saveProfile() {
    setSaving(true);
    setError("");

    try {
      const username = normalizeEditableUsername(form.username);
      if (username.length < 2 || username.length > 40) {
        throw new Error("Username must be between 2 and 40 characters.");
      }

      const res = await fetch("/api/users/profile", {
        method: "PUT",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ ...form, username }),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not save your profile.");

      setProfile(body);
      setForm({
        username: body.username ?? username,
        avatarURL: body.avatarURL ?? "",
        cardImageURL: body.cardImageURL ?? "",
        profileBio: body.profileBio ?? "",
      });
      setModalOpen(false);
      syncStoredUser(body);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function beginSteamAuth() {
    setSteamBusy(true);
    setError("");

    try {
      const res = await fetch("/api/users/profile/steam-auth-url", {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ returnUrl: `${window.location.origin}/profile` }),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.url) throw new Error(body?.message ?? "Could not start Steam sign-in.");

      window.location.href = body.url;
    } catch (err) {
      setError(err.message);
    } finally {
      setSteamBusy(false);
    }
  }

  async function unlinkSteam() {
    setSteamBusy(true);
    setError("");

    try {
      const res = await fetch("/api/users/profile/steam-link", {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not unlink Steam profile.");

      setProfile(body);
      setForm((prev) => ({ ...prev, steamProfile: "" }));
      syncStoredUser(body);
    } catch (err) {
      setError(err.message);
    } finally {
      setSteamBusy(false);
    }
  }

  async function beginDiscordAuth() {
    setDiscordBusy(true);
    setError("");

    try {
      const res = await fetch("/api/users/profile/discord-auth-url", {
        method: "POST",
        headers: getAuthHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ returnUrl: `${window.location.origin}/profile` }),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok || !body?.url) throw new Error(body?.message ?? "Could not start Discord sign-in.");

      window.location.href = body.url;
    } catch (err) {
      setError(err.message);
    } finally {
      setDiscordBusy(false);
    }
  }

  async function unlinkDiscord() {
    setDiscordBusy(true);
    setError("");

    try {
      const res = await fetch("/api/users/profile/discord-link", {
        method: "DELETE",
        headers: getAuthHeaders(),
      });

      const body = await res.json().catch(() => null);
      if (!res.ok) throw new Error(body?.message ?? "Could not unlink Discord profile.");

      setProfile(body);
      syncStoredUser(body);
    } catch (err) {
      setError(err.message);
    } finally {
      setDiscordBusy(false);
    }
  }

  function syncStoredUser(nextProfile) {
    const raw = localStorage.getItem("user");
    if (!raw) return;

      const stored = JSON.parse(raw);
      stored.username = nextProfile.username ?? stored.username;
      stored.avatarURL = nextProfile.avatarURL ?? nextProfile.discordAvatarURL ?? "";
      stored.teamId = nextProfile.team?.id ?? null;
      localStorage.setItem("user", JSON.stringify(stored));
      window.dispatchEvent(new Event("user-updated"));
    }

  const initials = useMemo(() => {
    return profile?.username ? profile.username.slice(0, 2).toUpperCase() : "??";
  }, [profile?.username]);

  const canEditProfile = profile && currentUser && Number(profile.id) === Number(currentUser.id);
  const recentFormEntries = useMemo(() => {
    const recentResults = Array.isArray(profile?.matchHistory)
      ? profile.matchHistory.slice(0, 5).map((match) => match?.result ?? null)
      : [];

    while (recentResults.length < 5) {
      recentResults.push(null);
    }

    return recentResults;
  }, [profile?.matchHistory]);

  const stats = profile?.stats ?? {
    matchesPlayed: 0,
    averageRating: null,
    averageScore: 0,
    shootingStrength: 0,
    passingStrength: 0,
    defenceStrength: 0,
    goalkeepingStrength: 0,
    primaryPosition: "N/A",
    recentForm: [],
    goals: 0,
    assists: 0,
    passes: 0,
    keyPasses: 0,
    shots: 0,
    shotsOnTarget: 0,
    tackles: 0,
    keyTackles: 0,
    interceptions: 0,
    keyInterceptions: 0,
    possessionsLost: 0,
    goalkeeperSaves: 0,
    goalkeeperCatches: 0,
    score: 0,
  };

  const strengthItems = [
    { label: "Shooting", value: stats.shootingStrength, icon: "goal" },
    { label: "Passing", value: stats.passingStrength, icon: "pass" },
    { label: "Defence", value: stats.defenceStrength, icon: "shield" },
    { label: "Goalkeeping", value: stats.goalkeepingStrength, icon: "glove" },
  ];

  const statGroups = {
    attack: [
      { label: "Goals", value: stats.goals, icon: "goal" },
      { label: "Shots", value: stats.shots, icon: "shot" },
      { label: "Shots on target", value: stats.shotsOnTarget, icon: "target" },
      { label: "Average score", value: formatDecimal(stats.averageScore), icon: "spark" },
    ],
    playmaking: [
      { label: "Assists", value: stats.assists, icon: "assist" },
      { label: "Passes", value: stats.passes, icon: "pass" },
      { label: "Key passes", value: stats.keyPasses, icon: "keypass" },
      { label: "Possessions lost", value: stats.possessionsLost, icon: "warning" },
    ],
    defence: [
      { label: "Tackles", value: stats.tackles, icon: "tackle" },
      { label: "Key tackles", value: stats.keyTackles, icon: "shield" },
      { label: "Interceptions", value: stats.interceptions, icon: "intercept" },
      { label: "Key interceptions", value: stats.keyInterceptions, icon: "radar" },
    ],
    goalkeeping: [
      { label: "GK saves", value: stats.goalkeeperSaves, icon: "glove" },
      { label: "GK catches", value: stats.goalkeeperCatches, icon: "catch" },
    ],
  };

  const statTabs = [
    { key: "attack", label: "Attack" },
    { key: "playmaking", label: "Playmaking" },
    { key: "defence", label: "Defence" },
    { key: "goalkeeping", label: "Goalkeeping" },
  ];

  return (
    <div style={s.root}>
      <Aurora />
      <Navbar />
      <main style={s.main}>
        {error && <div style={s.error}>{error}</div>}

        {loading ? (
          <div style={s.empty}>Loading profile...</div>
        ) : !profile ? (
          <div style={s.empty}>Profile could not be loaded.</div>
        ) : (
          <div style={s.profileFrame}>
            <aside style={s.matchRail}>
              <div style={s.sectionHeader}>
                <p style={s.kicker}>Matches</p>
                <h2 style={s.sectionTitle}>Match history</h2>
              </div>

              {profile.matchHistory?.length ? (
                <div style={s.matchRailList}>
                  {profile.matchHistory.map((match) => (
                    <Link
                      key={match.matchId}
                      to={`/matches/${match.matchId}`}
                      style={s.matchRailCard}
                      className="apl-hover-card"
                    >
                      <div style={s.matchRailTop}>
                        <span style={getMatchResultStyle(match.result)}>{match.result}</span>
                        <span style={s.matchRailDate}>
                          {formatTurkishDate(match.matchDate)}
                        </span>
                      </div>
                      <div style={s.matchRailScore}>
                        {match.homeTeamName}
                        <span style={s.matchRailScoreText}>
                          {match.homeScore ?? "-"}:{match.awayScore ?? "-"}
                        </span>
                        {match.awayTeamName}
                      </div>
                      <div style={s.matchRailMeta}>
                        <span>{match.position || "N/A"}</span>
                        <span>{match.rating ?? Math.round((match.score ?? 0) / 10)} rating</span>
                      </div>
                    </Link>
                  ))}
                </div>
              ) : (
                <p style={s.matchRailEmpty}>No matches played yet.</p>
              )}
            </aside>

            <div style={s.shell}>
              <section style={s.profileColumns}>
              <div style={s.leftStack}>
                <section style={s.playerPanel}>
                <div style={s.playerRow}>
                  {profile.avatarURL ? (
                    <img src={profile.avatarURL} alt={profile.username} style={s.avatarImg} />
                  ) : (
                    <div style={s.avatarFallback}>{initials}</div>
                  )}

                  <div style={s.identity}>
                    <p style={s.kicker}>Player</p>
                    <div style={s.identityHeader}>
                      <h1 style={s.name} title={profile.username}>{profile.username}</h1>
                      {canEditProfile && (
                        <button className="apl-hover-button" style={s.inlineEditButton} onClick={() => setModalOpen(true)}>
                          Edit profile
                        </button>
                      )}
                    </div>
                    <div style={s.identityMeta}>
                      <span style={s.identityChip}>PSO ID: {profile.psoid}</span>
                      <span style={getDiscordChipStyle(profile.discordLinked)}>
                        {profile.discordLinked ? `Discord: ${profile.discordUsername}` : "Discord not linked"}
                      </span>
                      <span style={getSteamChipStyle(profile.steamHours, profile.steamLinked)}>
                        {profile.steamLinked ? `${profile.steamHours ?? 0}h on PSO` : "Steam not linked"}
                      </span>
                    </div>
                  </div>
                </div>

                <div style={s.badgeRow}>
                  <span style={s.badge}>{profile.isAdmin ? "Admin account" : "League player"}</span>
                  <span style={s.badge}>{profile.team ? "Signed" : "Free agent"}</span>
                  {profile.team?.captain?.id === profile.id && <span style={s.badge}>Captain</span>}
                </div>

                <div style={s.bioPanel}>
                  <div style={s.bioBlock}>
                    <p style={s.kicker}>Bio</p>
                    <p style={s.bioText}>
                      {profile.profileBio?.trim()
                        ? profile.profileBio
                        : "Add a short note about your playstyle, availability, or what kind of team role you prefer."}
                    </p>
                  </div>

                  <div style={s.profileMetaGrid}>
                    <div style={s.metaTile}>
                      <span style={s.metaTileLabel}>Preferred position</span>
                      <strong style={s.metaTileValue}>{stats.primaryPosition || "N/A"}</strong>
                    </div>
                    <div style={s.metaTile}>
                      <span style={s.metaTileLabel}>Recent form</span>
                      <div style={s.formDotsRow}>
                        {recentFormEntries.map((value, index) => (
                          <span key={`${value ?? "empty"}-${index}`} style={getFormDotStyle(value)} title={getFormDotTitle(value)} />
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
                </section>

                <section style={s.section}>
                  <div style={s.sectionHeader}>
                    <p style={s.kicker}>Team</p>
                    <h2 style={s.sectionTitle}>{profile.team?.teamName ?? "Free agent"}</h2>
                  </div>

                  {profile.team ? (
                    <div style={s.teamRow}>
                      {profile.team.teamLogo ? (
                        <img src={profile.team.teamLogo} alt={profile.team.teamName} style={s.teamLogo} />
                      ) : (
                        <div style={s.teamLogoFallback}>
                          {profile.team.teamName.slice(0, 2).toUpperCase()}
                        </div>
                      )}

                      <div style={s.detailList}>
                        <MetaRow label="Division" value={profile.team.division} />
                        <MetaRow label="Captain" value={profile.team.captain.username} />
                        {profile.team.coOwner?.username && (
                          <MetaRow label="Co-captain" value={profile.team.coOwner.username} />
                        )}
                        <MetaRow label="Members" value={String(profile.team.membersCount)} />
                      </div>
                    </div>
                  ) : (
                    <div style={s.teamRow}>
                      <div style={s.teamLogoFallback}>
                        <FreeAgentGlyph />
                      </div>
                      <div style={s.detailList}>
                        <MetaRow label="Status" value="Free agent" />
                        <MetaRow label="Team" value="No current club" />
                      </div>
                    </div>
                  )}
                </section>

                <section style={s.section}>
                  <div style={s.sectionHeader}>
                    <p style={s.kicker}>Stats</p>
                    <h2 style={s.sectionTitle}>Player stats</h2>
                  </div>

                <div style={s.statTabs}>
                  {statTabs.map((tab) => (
                    <button
                      key={tab.key}
                        type="button"
                        className="apl-hover-button"
                        style={{
                          ...s.statTab,
                          ...(activeStatsCategory === tab.key ? s.statTabActive : null),
                        }}
                        onClick={() => setActiveStatsCategory(tab.key)}
                      >
                        {tab.label}
                      </button>
                    ))}
                </div>

                  <div key={activeStatsCategory} style={s.statsGrid} className="profile-stats-grid-fade">
                    {statGroups[activeStatsCategory].map((item) => (
                      <div key={item.label} style={s.statRow}>
                        <div style={s.statLead}>
                          <div style={s.statIconWrap}>
                            <StatGlyph type={item.icon} />
                          </div>
                          <span style={s.statLabel}>{item.label}</span>
                        </div>
                        <strong style={s.statValue}>{item.value}</strong>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              <div style={s.rightStack}>
                <PlayerFutCard profile={profile} stats={stats} initials={initials} />

                <section style={s.ratingPanel}>
                <div>
                  <p style={s.kicker}>Performance</p>
                  <h2 style={s.sectionTitle}>Overview</h2>
                  <p style={s.helper}>
                    {stats.matchesPlayed > 0
                      ? `Aggregated from ${stats.matchesPlayed} recorded match${stats.matchesPlayed === 1 ? "" : "es"}.`
                      : "No recorded match stats yet. Upload match results to start building this panel."}
                  </p>
                </div>

                <div style={s.ratingCircle}>
                  <span style={s.ratingValue}>{formatRating(stats.averageRating)}</span>
                  <span style={s.ratingText}>Average rating</span>
                </div>

                <div style={s.summaryGrid}>
                  <SummaryStat label="Matches" value={stats.matchesPlayed} />
                  <SummaryStat label="Average score" value={formatDecimal(stats.averageScore)} compact />
                  <SummaryStat label="Total score" value={stats.score} />
                </div>

                <div style={s.strengthGrid}>
                  {strengthItems.map((item) => (
                    <StrengthStat key={item.label} label={item.label} value={item.value} icon={item.icon} />
                  ))}
                </div>
                </section>

                <section style={s.section}>
                  <div style={s.sectionHeader}>
                    <p style={s.kicker}>Details</p>
                    <h2 style={s.sectionTitle}>Player info</h2>
                  </div>

                  <div style={s.detailList}>
                    <MetaRow label="Account ID" value={`#${profile.id}`} />
                    <MetaRow label="Current team" value={profile.team?.teamName ?? "No team"} />
                    <MetaRow label="Primary role" value={stats.primaryPosition || "N/A"} />
                    <MetaRow label="Discord" value={profile.discordLinked ? profile.discordUsername : "Not linked"} />
                    <MetaRow label="Steam" value={profile.steamLinked ? "Linked to Steam" : "Not linked"} />
                    <MetaRow label="PSO hours" value={profile.steamLinked ? `${profile.steamHours ?? 0}h` : "Not available"} />
                  </div>
                </section>
              </div>
            </section>

            <section style={s.historySection}>
              <div style={s.sectionHeader}>
                <p style={s.kicker}>History</p>
                <h2 style={s.sectionTitle}>Transfer history</h2>
              </div>

              {profile.transferHistory.length === 0 ? (
                <div style={s.empty}>No transfer records yet.</div>
              ) : (
                <div style={s.historyList}>
                  {profile.transferHistory.map((transfer) => (
                    <div key={transfer.id} style={s.historyRow}>
                      <div>
                        <p style={s.historyTeams}>
                          {transfer.fromTeam?.teamName ?? "Free Agent"} <span style={s.arrow}>-&gt;</span> {transfer.toTeam?.teamName ?? "Free Agent"}
                        </p>
                        <p style={s.historyNote}>{transfer.notes || "Standard transfer move."}</p>
                      </div>
                      <span style={s.historyDate}>{formatTurkishDateTime(transfer.transferDate)} TR</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
            </div>
          </div>
        )}
      </main>

      {modalOpen && profile && canEditProfile && (
        <div className="apl-modal-backdrop">
          <div style={s.modal} className="apl-modal-card">
            <div style={s.modalHead}>
              <div>
                <p style={s.kicker}>Edit profile</p>
                <h2 style={s.modalTitle}>Update player info</h2>
              </div>
              <button style={s.closeButton} onClick={() => setModalOpen(false)}>Close</button>
            </div>

            <div style={s.field}>
              <label style={s.label}>Player name</label>
              <input
                type="text"
                value={form.username}
                onChange={(e) => setForm((prev) => ({ ...prev, username: e.target.value }))}
                placeholder="Your display name"
                style={s.input}
                maxLength={40}
              />
              <p style={s.fieldHint}>2-40 characters. Match pages and result history will use this current name.</p>
            </div>

            <div style={s.field}>
              <label style={s.label}>Profile picture URL</label>
              <input
                type="url"
                value={form.avatarURL}
                onChange={(e) => setForm((prev) => ({ ...prev, avatarURL: e.target.value }))}
                placeholder="https://..."
                style={s.input}
              />
            </div>

            <div style={s.field}>
              <label style={s.label}>FUT card photo URL</label>
              <input
                type="url"
                value={form.cardImageURL}
                onChange={(e) => setForm((prev) => ({ ...prev, cardImageURL: e.target.value }))}
                placeholder="https://..."
                style={s.input}
              />
              <p style={s.fieldHint}>Separate from your avatar. This is the image used inside your FIFA-style card.</p>
            </div>

            <div style={s.field}>
              <label style={s.label}>Player bio</label>
              <textarea
                value={form.profileBio}
                onChange={(e) => setForm((prev) => ({ ...prev, profileBio: e.target.value }))}
                placeholder="Write a short profile note..."
                style={s.textarea}
                maxLength={280}
              />
              <p style={s.fieldHint}>{form.profileBio.length}/280 characters</p>
            </div>

            <div style={s.field}>
              <label style={s.label}>Steam account</label>
              <p style={s.fieldHint}>Use the Steam login page to connect your public Steam account and sync Pro Soccer Online hours.</p>
            </div>

            <div style={s.modalActions}>
              {profile.discordLinked && (
                <button className="apl-hover-button" style={s.unlinkButton} onClick={unlinkDiscord} disabled={discordBusy}>
                  {discordBusy ? "Working..." : "Unlink Discord"}
                </button>
              )}
              {profile.steamLinked && (
                <button className="apl-hover-button" style={s.unlinkButton} onClick={unlinkSteam} disabled={steamBusy}>
                  {steamBusy ? "Working..." : "Unlink Steam"}
                </button>
              )}
              <button
                className="apl-hover-button"
                style={s.secondaryButton}
                onClick={beginDiscordAuth}
                disabled={discordBusy}
              >
                {discordBusy ? "Working..." : "Sign in with Discord"}
              </button>
              <button
                className="apl-hover-button"
                style={s.secondaryButton}
                onClick={beginSteamAuth}
                disabled={steamBusy}
              >
                {steamBusy ? "Working..." : "Sign in with Steam"}
              </button>
              <button className="apl-hover-button" style={s.secondaryButton} onClick={() => setModalOpen(false)}>
                Cancel
              </button>
              <button className="apl-hover-button" style={s.primaryButton} onClick={saveProfile} disabled={saving}>
                {saving ? "Saving..." : "Save profile"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function PlayerFutCard({ profile, stats, initials }) {
  const photoUrl = resolveCardPhotoUrl(profile.cardImageURL) || profile.avatarURL || profile.discordAvatarURL || "";
  const cardStats = buildFutCardStats(stats);
  const position = normalizeCardPosition(stats.primaryPosition);
  const rating = stats.averageRating == null ? "--" : Math.round(Number(stats.averageRating));
  const cardBackground = getFutCardBackground(rating);

  return (
    <section style={s.cardShowcasePanel}>
      <div style={s.sectionHeader}>
        <p style={s.kicker}>FUT card</p>
        <h2 style={s.sectionTitle}>Player card</h2>
      </div>

      <div style={s.futCardFrame} className="apl-hover-card">
        <div style={{ ...s.futCardBackground, backgroundImage: cardBackground }} />

        <div style={s.futTopLeft}>
          <span style={s.futRating}>{rating}</span>
          <span style={s.futPosition}>{position}</span>
        </div>

        <div style={s.futTeamBadge}>
          {profile.team?.teamLogo ? (
            <img src={profile.team.teamLogo} alt={profile.team.teamName} style={s.futTeamLogo} />
          ) : (
            <span style={s.futTeamFallback}>APL</span>
          )}
        </div>

        <div style={s.futPhotoWrap}>
          {photoUrl ? (
            <img src={photoUrl} alt={`${profile.username} card`} style={s.futPhoto} />
          ) : (
            <div style={s.futPhotoFallback}>{initials}</div>
          )}
        </div>

        <div style={s.futNamePlate}>{profile.username}</div>

        <div style={s.futStatsGrid}>
          {cardStats.map((item) => (
            <div key={item.label} style={s.futStatItem}>
              <strong style={s.futStatValue}>{item.value}</strong>
              <span style={s.futStatLabel}>{item.label}</span>
            </div>
          ))}
        </div>
      </div>

      <p style={s.cardHint}>
        OVR uses the same live rating model as profiles, awards, and leaderboards. The card photo can be changed here or with Discord <strong>/photo</strong>.
      </p>
    </section>
  );
}

function normalizeEditableUsername(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function resolveCardPhotoUrl(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  if (/^(https?:|data:)/i.test(raw) || raw.startsWith("/")) return raw;
  if (raw.startsWith("api/bot/users/card-photos/")) return `/${raw}`;
  if (/^user-\d+-\d+\.(png|jpe?g|webp|gif)$/i.test(raw)) {
    return `/api/bot/users/card-photos/${raw}`;
  }
  return raw;
}

function getFutCardBackground(rating, forceTotw = false) {
  if (forceTotw) {
    return "url('/fut-card-totw.png?v=20260419')";
  }

  const numericRating = Number(rating);
  if (Number.isFinite(numericRating) && numericRating < 30) {
    return "url('/fut-card-bronze.png')";
  }

  if (Number.isFinite(numericRating) && numericRating < 50) {
    return "url('/fut-card-silver.png')";
  }

  return "url('/fut-card-rare-gold.png')";
}

function SummaryStat({ label, value, compact = false }) {
  return (
    <div style={s.summaryItem}>
      <span style={s.summaryLabel}>{label}</span>
      <strong style={{ ...s.summaryValue, ...(compact ? s.summaryValueCompact : null) }}>{value}</strong>
    </div>
  );
}

function StrengthStat({ label, value, icon }) {
  const safeValue = Math.max(0, Math.min(100, Number(value ?? 0)));
  const radius = 32;
  const center = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (safeValue / 100) * circumference;
  const gradientId = `strength-ring-${label.toLowerCase().replace(/\s+/g, "-")}`;

  return (
    <div style={s.strengthCard}>
      <div style={s.strengthRingWrap}>
        <svg width="88" height="88" viewBox="0 0 88 88" style={s.strengthSvg}>
          <circle cx={center} cy={center} r={radius} stroke="rgba(255,255,255,0.08)" strokeWidth="8" fill="none" />
          <circle
            cx={center}
            cy={center}
            r={radius}
            stroke={`url(#${gradientId})`}
            strokeWidth="8"
            fill="none"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform={`rotate(-90 ${center} ${center})`}
          />
          <defs>
            <linearGradient id={gradientId} x1="16" y1="16" x2="80" y2="80">
              <stop offset="0%" stopColor="#4ade80" />
              <stop offset="100%" stopColor="#bbf7d0" />
            </linearGradient>
          </defs>
        </svg>
        <div style={s.strengthIconCircle}>
          <StatGlyph type={icon} size={24} />
        </div>
      </div>
      <div style={s.strengthInfo}>
        <strong style={s.strengthValue}>{formatPercent(safeValue)}</strong>
        <span style={s.strengthLabel}>{label}</span>
      </div>
    </div>
  );
}

function StatGlyph({ type, size = 18 }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  };

  switch (type) {
    case "goal":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="5.5" />
          <path d="M12 6.5l2.4 1.6-.9 2.7h-3L9.6 8.1 12 6.5z" />
          <path d="M7.5 14l2.6-1.8h3.8l2.6 1.8-1 3h-7l-1-3z" />
        </svg>
      );
    case "assist":
      return (
        <svg {...common}>
          <path d="M4 16c2.3-4.4 5.5-7.8 11.5-9l1.5 1.7c-2.2 5.7-6 8.8-10.8 10.6L4 16z" />
          <path d="M15.8 7.9l2.4-2.4 1.9 1.9-2.4 2.4" />
        </svg>
      );
    case "pass":
      return (
        <svg {...common}>
          <circle cx="7" cy="12" r="2.2" />
          <path d="M11 12h8" />
          <path d="M16 9l3 3-3 3" />
        </svg>
      );
    case "keypass":
      return (
        <svg {...common}>
          <path d="M5 14a3 3 0 115.2 2.1L8.7 17.5H7.2v1.5H5.7v-1.6l1.9-1.9A3 3 0 015 14z" />
          <path d="M13 10l6-6" />
          <path d="M16 7l1 1" />
          <path d="M18 5l1 1" />
        </svg>
      );
    case "shot":
      return (
        <svg {...common}>
          <circle cx="8" cy="15" r="2" />
          <path d="M10 13l7-7" />
          <path d="M14 6h3v3" />
        </svg>
      );
    case "target":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="3.2" />
          <path d="M12 5v2" />
          <path d="M19 12h-2" />
          <path d="M12 19v-2" />
          <path d="M5 12h2" />
        </svg>
      );
    case "tackle":
      return (
        <svg {...common}>
          <path d="M5 17l5-5" />
          <path d="M8 8l3 3" />
          <path d="M13 6l5 5" />
          <path d="M10 14l4 4" />
        </svg>
      );
    case "shield":
      return (
        <svg {...common}>
          <path d="M12 4l6 2.4v4.7c0 4.4-2.3 7.7-6 8.9-3.7-1.2-6-4.5-6-8.9V6.4L12 4z" />
          <path d="M9.7 12l1.5 1.7 3.2-3.7" />
        </svg>
      );
    case "intercept":
      return (
        <svg {...common}>
          <path d="M4 18L18 4" />
          <path d="M8 4h10v10" />
        </svg>
      );
    case "radar":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7.5" />
          <path d="M12 12l5-2.5" />
          <path d="M12 4.5a7.5 7.5 0 017.5 7.5" />
        </svg>
      );
    case "warning":
      return (
        <svg {...common}>
          <path d="M12 4l8 14H4L12 4z" />
          <path d="M12 9v4" />
          <path d="M12 16h.01" />
        </svg>
      );
    case "glove":
      return (
        <svg {...common}>
          <path d="M8 11V6.5a1 1 0 112 0V10" />
          <path d="M10 10V5.5a1 1 0 112 0V10" />
          <path d="M12 10V6a1 1 0 112 0v5" />
          <path d="M14 11V7.5a1 1 0 112 0V14c0 3-2 5-5 5h-1.2A4.8 4.8 0 015 14.2V12a1 1 0 112 0v1.2" />
        </svg>
      );
    case "catch":
      return (
        <svg {...common}>
          <path d="M7 15c1.2-2.5 3.1-4.2 5.9-5.1 1.5 1 2.7 2.3 3.6 3.9-1.2 2.6-3.2 4.3-5.9 5.2A9.5 9.5 0 017 15z" />
          <circle cx="12" cy="13" r="1.7" />
        </svg>
      );
    case "spark":
      return (
        <svg {...common}>
          <path d="M12 4l1.7 4.3L18 10l-4.3 1.7L12 16l-1.7-4.3L6 10l4.3-1.7L12 4z" />
        </svg>
      );
    case "compass":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7.5" />
          <path d="M15.5 8.5l-2 5-5 2 2-5 5-2z" />
        </svg>
      );
    case "fixture":
      return (
        <svg {...common}>
          <rect x="4.5" y="5" width="15" height="14" rx="2.5" />
          <path d="M8 3.8v2.4" />
          <path d="M16 3.8v2.4" />
          <path d="M4.5 9h15" />
        </svg>
      );
    case "crest":
      return (
        <svg {...common}>
          <path d="M12 4l6 2.2v4.6c0 4.3-2.4 7.4-6 8.8-3.6-1.4-6-4.5-6-8.8V6.2L12 4z" />
          <path d="M9.2 12h5.6" />
          <path d="M12 9.2v5.6" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="7.5" />
        </svg>
      );
  }
}

function FreeAgentGlyph() {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="8" r="3.2" />
      <path d="M6 19c1.4-2.7 3.5-4 6-4s4.6 1.3 6 4" />
      <path d="M5 5l14 14" opacity="0.7" />
    </svg>
  );
}

function MetaRow({ label, value }) {
  return (
    <div style={s.metaRow}>
      <span style={s.metaLabel}>{label}</span>
      <span style={s.metaValue}>{value}</span>
    </div>
  );
}

function formatRating(value) {
  return value == null ? "--" : Math.round(value).toString();
}

function buildFutCardStats(stats) {
  const rating = Number(stats.averageRating ?? 0);
  const shooting = Number(stats.shootingStrength ?? 0);
  const passing = Number(stats.passingStrength ?? 0);
  const defence = Number(stats.defenceStrength ?? 0);
  const goalkeeping = Number(stats.goalkeepingStrength ?? 0);
  const isGoalkeeper = normalizeCardPosition(stats.primaryPosition) === "GK";

  if (isGoalkeeper) {
    return [
      { label: "DIV", value: toCardStat(goalkeeping || rating) },
      { label: "HAN", value: toCardStat((goalkeeping * 0.72) + (defence * 0.18) + (rating * 0.1)) },
      { label: "KIC", value: toCardStat((passing * 0.6) + (rating * 0.4)) },
      { label: "REF", value: toCardStat((goalkeeping * 0.58) + (rating * 0.42)) },
      { label: "SPE", value: toCardStat((rating * 0.65) + (shooting * 0.2) + (passing * 0.15)) },
      { label: "POS", value: toCardStat((defence * 0.35) + (goalkeeping * 0.45) + (rating * 0.2)) },
    ];
  }

  return [
    { label: "PAC", value: toCardStat((rating * 0.65) + (shooting * 0.18) + (passing * 0.17)) },
    { label: "SHO", value: toCardStat(shooting) },
    { label: "PAS", value: toCardStat(passing) },
    { label: "DRI", value: toCardStat((rating * 0.4) + (passing * 0.35) + (shooting * 0.25)) },
    { label: "DEF", value: toCardStat(defence) },
    { label: "PHY", value: toCardStat((rating * 0.45) + (defence * 0.45) + (shooting * 0.1)) },
  ];
}

function normalizeCardPosition(value) {
  const normalized = (value || "N/A").toString().trim().toUpperCase();
  return normalized && normalized !== "N/A" ? normalized : "--";
}

function toCardStat(value) {
  const numeric = Number.isFinite(Number(value)) ? Number(value) : 0;
  return Math.max(0, Math.min(99, Math.round(numeric))).toString().padStart(2, "0");
}

function formatDecimal(value) {
  return Number(value ?? 0).toFixed(1);
}

function formatPercent(value) {
  return `${Math.round(Number(value ?? 0))}%`;
}

function getSteamChipStyle(hours, linked) {
  if (!linked) {
    return {
      ...s.identityChip,
      color: "#d4d7dc",
      background: "rgba(255,255,255,0.05)",
      border: "1px solid rgba(255,255,255,0.1)",
    };
  }

  const totalHours = Number(hours ?? 0);

  if (totalHours >= 900) {
    return {
      ...s.identityChip,
      color: "#d8ffe5",
      background: "rgba(34,197,94,0.16)",
      border: "1px solid rgba(34,197,94,0.34)",
    };
  }

  if (totalHours >= 400) {
    return {
      ...s.identityChip,
      color: "#e5e7eb",
      background: "rgba(107,114,128,0.18)",
      border: "1px solid rgba(107,114,128,0.34)",
    };
  }

  if (totalHours >= 200) {
    return {
      ...s.identityChip,
      color: "#ffe7c2",
      background: "rgba(249,115,22,0.16)",
      border: "1px solid rgba(249,115,22,0.34)",
    };
  }

  return {
    ...s.identityChip,
    color: "#ffd5d5",
    background: "rgba(239,68,68,0.16)",
    border: "1px solid rgba(239,68,68,0.32)",
  };
}

function getDiscordChipStyle(linked) {
  if (!linked) {
    return {
      ...s.identityChip,
      color: "#d4d7dc",
      background: "rgba(255,255,255,0.05)",
      border: "1px solid rgba(255,255,255,0.1)",
    };
  }

  return {
    ...s.identityChip,
    color: "#e8e4ff",
    background: "rgba(88,101,242,0.18)",
    border: "1px solid rgba(88,101,242,0.34)",
  };
}

function getFormDotStyle(value) {
  let background = "rgba(148,163,184,0.45)";
  let boxShadow = "none";

  if (value === "W") {
    background = "#22c55e";
    boxShadow = "0 0 14px rgba(34,197,94,0.4)";
  } else if (value === "L") {
    background = "#ef4444";
    boxShadow = "0 0 14px rgba(239,68,68,0.35)";
  } else if (value === "D") {
    background = "#f59e0b";
    boxShadow = "0 0 14px rgba(245,158,11,0.35)";
  }

  return {
    width: "12px",
    height: "12px",
    borderRadius: "50%",
    background,
    boxShadow,
    border: "1px solid rgba(255,255,255,0.1)",
  };
}

function getFormDotTitle(value) {
  if (value === "W") {
    return "Win";
  }

  if (value === "L") {
    return "Loss";
  }

  if (value === "D") {
    return "Draw";
  }

  return "No match";
}

function getMatchResultStyle(result) {
  const colors = {
    W: {
      color: "#dcfce7",
      background: "rgba(34,197,94,0.16)",
      border: "1px solid rgba(34,197,94,0.28)",
    },
    D: {
      color: "#f3f4f6",
      background: "rgba(107,114,128,0.14)",
      border: "1px solid rgba(148,163,184,0.18)",
    },
    L: {
      color: "#fecaca",
      background: "rgba(239,68,68,0.14)",
      border: "1px solid rgba(239,68,68,0.24)",
    },
  };

  return {
    ...colors[result],
    minWidth: "34px",
    height: "34px",
    borderRadius: "999px",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "13px",
    fontWeight: 800,
  };
}

const s = {
  root: {
    minHeight: "100vh",
    background: "#060a06",
    color: "#e5e7eb",
    fontFamily: "'DM Sans', sans-serif",
  },
  main: {
    position: "relative",
    zIndex: 1,
    maxWidth: "1460px",
    margin: "0 auto",
    padding: "128px 2rem 4rem",
  },
  profileFrame: {
    display: "grid",
    gridTemplateColumns: "280px minmax(0, 1fr)",
    gap: "1rem",
    alignItems: "start",
  },
  matchRail: {
    position: "sticky",
    top: "120px",
    background: "rgba(9, 16, 11, 0.96)",
    border: "1px solid rgba(255,255,255,0.09)",
    borderRadius: "24px",
    padding: "1.2rem",
    maxHeight: "calc(100vh - 150px)",
    overflowY: "auto",
  },
  matchRailList: {
    display: "flex",
    flexDirection: "column",
    gap: "0.75rem",
  },
  matchRailCard: {
    display: "block",
    borderRadius: "18px",
    border: "1px solid rgba(255,255,255,0.07)",
    background: "rgba(255,255,255,0.025)",
    padding: "0.95rem",
    cursor: "pointer",
  },
  matchRailTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "0.8rem",
  },
  matchRailDate: {
    color: "#9aa8a0",
    fontSize: "12px",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.08em",
  },
  matchRailScore: {
    display: "flex",
    flexDirection: "column",
    gap: "0.35rem",
    color: "#f2f8f3",
    fontSize: "14px",
    lineHeight: 1.35,
    fontWeight: 700,
  },
  matchRailScoreText: {
    color: "#7ff0a0",
    fontSize: "24px",
    fontWeight: 800,
    lineHeight: 1,
  },
  matchRailMeta: {
    marginTop: "0.85rem",
    display: "flex",
    justifyContent: "space-between",
    gap: "0.8rem",
    color: "#a7b4ab",
    fontSize: "12px",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.06em",
  },
  matchRailEmpty: {
    color: "#a7b4ab",
    fontSize: "14px",
    lineHeight: 1.6,
    margin: 0,
  },
  shell: {
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
    background: "linear-gradient(180deg, rgba(5, 11, 7, 0.84), rgba(4, 9, 6, 0.9))",
    border: "1px solid rgba(255,255,255,0.06)",
    borderRadius: "28px",
    padding: "1rem",
    backdropFilter: "blur(18px)",
    boxShadow: "0 24px 80px rgba(0,0,0,0.22)",
  },
  error: {
    background: "rgba(239,68,68,0.1)",
    border: "1px solid rgba(239,68,68,0.24)",
    borderRadius: "14px",
    color: "#fecaca",
    padding: "12px 14px",
    fontSize: "14px",
    marginBottom: "1rem",
  },
  empty: {
    padding: "1.2rem 0",
    color: "#a7b4ab",
    fontSize: "15px",
  },
  profileColumns: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))",
    gap: "1rem",
    alignItems: "start",
  },
  leftStack: {
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
  },
  rightStack: {
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
  },
  playerPanel: {
    background: "rgba(9, 16, 11, 0.96)",
    border: "1px solid rgba(255,255,255,0.09)",
    borderRadius: "20px",
    padding: "1.35rem",
    height: "fit-content",
  },
  ratingPanel: {
    background: "rgba(9, 16, 11, 0.96)",
    border: "1px solid rgba(255,255,255,0.09)",
    borderRadius: "20px",
    padding: "1.35rem",
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
    height: "fit-content",
  },
  cardShowcasePanel: {
    background: "radial-gradient(circle at 50% 0%, rgba(250, 204, 21, 0.1), rgba(9, 16, 11, 0.96) 44%)",
    border: "1px solid rgba(250,204,21,0.16)",
    borderRadius: "20px",
    padding: "1.35rem",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "0.9rem",
    height: "fit-content",
  },
  futCardFrame: {
    width: "min(265px, 100%)",
    aspectRatio: "540 / 820",
    position: "relative",
    isolation: "isolate",
    filter: "drop-shadow(0 24px 55px rgba(0,0,0,0.42))",
  },
  futCardBackground: {
    position: "absolute",
    inset: 0,
    zIndex: 0,
    backgroundImage: "url('/fut-card-rare-gold.png')",
    backgroundSize: "100% 100%",
    backgroundRepeat: "no-repeat",
  },
  futTopLeft: {
    position: "absolute",
    zIndex: 2,
    top: "12%",
    left: "15%",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    color: "#33240a",
    textShadow: "0 1px 0 rgba(255,255,255,0.2)",
  },
  futRating: {
    fontSize: "clamp(34px, 4vw, 44px)",
    lineHeight: 0.9,
    fontWeight: 900,
    letterSpacing: "-0.08em",
  },
  futPosition: {
    marginTop: "0.2rem",
    fontSize: "15px",
    fontWeight: 900,
    letterSpacing: "0.08em",
  },
  futTeamBadge: {
    position: "absolute",
    zIndex: 2,
    top: "27.5%",
    left: "16.2%",
    width: "34px",
    height: "34px",
    display: "grid",
    placeItems: "center",
  },
  futTeamLogo: {
    maxWidth: "100%",
    maxHeight: "100%",
    objectFit: "contain",
    filter: "drop-shadow(0 2px 3px rgba(0,0,0,0.28))",
  },
  futTeamFallback: {
    color: "#3b2b0c",
    fontSize: "11px",
    fontWeight: 900,
    letterSpacing: "0.08em",
  },
  futPhotoWrap: {
    position: "absolute",
    zIndex: 1,
    top: "14%",
    left: "34%",
    width: "47%",
    height: "42%",
    display: "grid",
    placeItems: "end center",
    overflow: "hidden",
  },
  futPhoto: {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    objectPosition: "center top",
    filter: "drop-shadow(0 8px 8px rgba(0,0,0,0.32))",
    borderRadius: "44% 44% 18% 18%",
  },
  futPhotoFallback: {
    width: "98px",
    height: "98px",
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
    background: "linear-gradient(135deg, rgba(8, 20, 12, 0.92), rgba(19, 75, 31, 0.84))",
    color: "#f8edba",
    border: "2px solid rgba(74, 46, 7, 0.45)",
    fontSize: "34px",
    fontWeight: 900,
  },
  futNamePlate: {
    position: "absolute",
    zIndex: 3,
    left: "18%",
    right: "18%",
    top: "58%",
    textAlign: "center",
    color: "#33240a",
    fontSize: "20px",
    fontWeight: 900,
    lineHeight: 1,
    textTransform: "uppercase",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    textShadow: "0 1px 0 rgba(255,255,255,0.25)",
  },
  futStatsGrid: {
    position: "absolute",
    zIndex: 3,
    left: "20%",
    right: "20%",
    bottom: "17%",
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    columnGap: "0.65rem",
    rowGap: "0.15rem",
  },
  futStatItem: {
    display: "flex",
    alignItems: "baseline",
    gap: "0.22rem",
    color: "#3a2b10",
    fontWeight: 900,
    justifyContent: "center",
  },
  futStatValue: {
    fontSize: "18px",
    lineHeight: 1,
  },
  futStatLabel: {
    fontSize: "12px",
    letterSpacing: "0.02em",
  },
  cardHint: {
    maxWidth: "330px",
    color: "#b8c8bd",
    fontSize: "13px",
    lineHeight: 1.55,
    margin: 0,
    textAlign: "center",
  },
  playerRow: {
    display: "flex",
    alignItems: "center",
    gap: "1rem",
    flexWrap: "wrap",
  },
  avatarImg: {
    width: "100px",
    height: "100px",
    borderRadius: "24px",
    objectFit: "cover",
    border: "1px solid rgba(74,222,128,0.18)",
  },
  avatarFallback: {
    width: "100px",
    height: "100px",
    borderRadius: "24px",
    display: "grid",
    placeItems: "center",
    background: "linear-gradient(135deg, rgba(22,163,74,0.18), rgba(9,16,11,0.96))",
    color: "#dcfce7",
    fontSize: "34px",
    fontWeight: 800,
    border: "1px solid rgba(74,222,128,0.18)",
  },
  identity: {
    minWidth: 0,
    flex: 1,
  },
  identityHeader: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr) auto",
    alignItems: "start",
    gap: "1rem",
  },
  kicker: {
    color: "#7ff0a0",
    fontSize: "12px",
    textTransform: "uppercase",
    letterSpacing: "0.12em",
    fontWeight: 700,
    marginBottom: "0.55rem",
  },
  name: {
    margin: 0,
    color: "#f2f8f3",
    maxWidth: "100%",
    fontSize: "clamp(30px, 3.6vw, 50px)",
    lineHeight: 0.98,
    letterSpacing: "-0.03em",
    overflow: "hidden",
    display: "-webkit-box",
    WebkitLineClamp: 2,
    WebkitBoxOrient: "vertical",
    overflowWrap: "anywhere",
  },
  identityMeta: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.55rem",
    marginTop: "0.75rem",
  },
  identityChip: {
    padding: "0.45rem 0.7rem",
    borderRadius: "999px",
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.08)",
    color: "#dce6de",
    fontSize: "13px",
    fontWeight: 600,
  },
  buttonRow: {
    display: "flex",
    gap: "0.85rem",
    flexWrap: "wrap",
    marginTop: "1.3rem",
  },
  inlineEditButton: {
    border: "1px solid rgba(74,222,128,0.16)",
    borderRadius: "999px",
    background: "rgba(255,255,255,0.03)",
    color: "#eaf7ee",
    padding: "9px 14px",
    fontSize: "13px",
    fontWeight: 700,
    flexShrink: 0,
  },
  primaryButton: {
    minWidth: "148px",
    border: "1px solid rgba(22,163,74,0.24)",
    borderRadius: "12px",
    background: "linear-gradient(180deg, #3b9e4e, #2f8040)",
    color: "#f0fdf4",
    padding: "11px 18px",
    fontSize: "15px",
    fontWeight: 700,
  },
  secondaryButton: {
    minWidth: "148px",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: "12px",
    background: "rgba(255,255,255,0.04)",
    color: "#e5e7eb",
    padding: "11px 18px",
    fontSize: "15px",
    fontWeight: 700,
  },
  badgeRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.6rem",
    marginTop: "1rem",
  },
  badge: {
    padding: "7px 12px",
    borderRadius: "999px",
    background: "rgba(255,255,255,0.04)",
    border: "1px solid rgba(255,255,255,0.07)",
    color: "#dce6de",
    fontSize: "12px",
    fontWeight: 700,
  },
  bioPanel: {
    marginTop: "1.5rem",
    paddingTop: "1.4rem",
    borderTop: "1px solid rgba(255,255,255,0.08)",
    display: "flex",
    flexDirection: "column",
    gap: "1.5rem",
  },
  bioBlock: {
    maxWidth: "390px",
  },
  bioText: {
    color: "#d8e3dc",
    fontSize: "15px",
    lineHeight: 1.7,
    margin: 0,
  },
  profileMetaGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    gap: "0.8rem",
  },
  metaTile: {
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: "16px",
    background: "rgba(255,255,255,0.025)",
    padding: "1rem",
    minHeight: "98px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
  },
  metaTileLabel: {
    color: "#9ba9a0",
    fontSize: "12px",
    letterSpacing: "0.08em",
    textTransform: "uppercase",
  },
  metaTileValue: {
    color: "#f2f8f3",
    fontSize: "28px",
    fontWeight: 800,
    lineHeight: 1,
  },
  formDotsRow: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    gap: "0.55rem",
    minHeight: "28px",
  },
  sectionHeader: {
    marginBottom: "1rem",
  },
  sectionTitle: {
    color: "#f2f8f3",
    fontSize: "26px",
    lineHeight: 1.1,
    margin: 0,
  },
  helper: {
    color: "#c3cec6",
    fontSize: "15px",
    lineHeight: 1.65,
    marginTop: "0.65rem",
  },
  ratingCircle: {
    width: "152px",
    height: "152px",
    borderRadius: "50%",
    margin: "0 auto",
    background: "radial-gradient(circle at 35% 30%, rgba(134,239,172,0.24), rgba(7,13,9,0.98) 72%)",
    border: "1px solid rgba(74,222,128,0.2)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
  },
  ratingValue: {
    display: "block",
    fontSize: "48px",
    fontWeight: 800,
    color: "#f2f8f3",
    lineHeight: 1,
  },
  ratingText: {
    display: "block",
    marginTop: "0.5rem",
    fontSize: "12px",
    textTransform: "uppercase",
    letterSpacing: "0.11em",
    color: "#7ff0a0",
    fontWeight: 700,
  },
  summaryGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))",
    gap: "0.8rem",
  },
  summaryItem: {
    padding: "0.8rem 0.9rem",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: "14px",
    background: "rgba(255,255,255,0.025)",
    minHeight: "90px",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
  },
  summaryLabel: {
    display: "block",
    color: "#b4c0b8",
    fontSize: "12px",
    textTransform: "uppercase",
    letterSpacing: "0.08em",
    minHeight: "30px",
    lineHeight: 1.3,
  },
  summaryValue: {
    color: "#f2f8f3",
    fontSize: "32px",
    fontWeight: 800,
    lineHeight: 1,
  },
  summaryValueCompact: {
    letterSpacing: "-0.03em",
  },
  strengthGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))",
    gap: "0.8rem",
  },
  strengthCard: {
    padding: "0.8rem 0.75rem 0.75rem",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: "14px",
    background: "rgba(255,255,255,0.025)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "0.7rem",
  },
  strengthRingWrap: {
    position: "relative",
    width: "88px",
    height: "88px",
    display: "grid",
    placeItems: "center",
  },
  strengthSvg: {
    position: "absolute",
    inset: 0,
    display: "block",
  },
  strengthIconCircle: {
    width: "56px",
    height: "56px",
    borderRadius: "50%",
    display: "grid",
    placeItems: "center",
    color: "#9ef3b7",
    background: "radial-gradient(circle at 30% 30%, rgba(74,222,128,0.16), rgba(12,22,15,0.98))",
    border: "1px solid rgba(122, 247, 160, 0.12)",
  },
  strengthInfo: {
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: "0.3rem",
  },
  strengthValue: {
    color: "#f2f8f3",
    fontSize: "26px",
    fontWeight: 800,
    lineHeight: 1,
  },
  strengthLabel: {
    color: "#dce6de",
    fontSize: "12px",
    fontWeight: 700,
    textTransform: "uppercase",
    letterSpacing: "0.07em",
    textAlign: "center",
  },
  contentGrid: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1.15fr) minmax(320px, 0.85fr)",
    gap: "1.25rem",
    alignItems: "start",
  },
  section: {
    background: "rgba(9, 16, 11, 0.96)",
    border: "1px solid rgba(255,255,255,0.09)",
    borderRadius: "20px",
    padding: "1.2rem",
  },
  sideStack: {
    display: "flex",
    flexDirection: "column",
    gap: "1rem",
  },
  statTabs: {
    display: "grid",
    gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
    gap: "0.4rem",
    padding: "0.45rem",
    marginBottom: "1rem",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: "18px",
    background: "rgba(255,255,255,0.02)",
  },
  statTab: {
    border: "none",
    borderRadius: "14px",
    background: "transparent",
    color: "#9aa8a0",
    minHeight: "38px",
    padding: "8px 6px",
    fontSize: "10px",
    fontWeight: 700,
    lineHeight: 1.15,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    transition: "background 180ms ease, color 180ms ease, box-shadow 180ms ease, transform 180ms ease",
  },
  statTabActive: {
    background: "linear-gradient(180deg, rgba(28, 70, 39, 0.95), rgba(12, 24, 16, 0.92))",
    color: "#f2f8f3",
    boxShadow: "inset 0 0 0 1px rgba(122, 247, 160, 0.12)",
  },
  bodyMuted: {
    color: "#c3cec6",
    fontSize: "15px",
    lineHeight: 1.7,
  },
  statsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
    gap: "0.75rem",
  },
  statLead: {
    display: "flex",
    alignItems: "center",
    gap: "0.8rem",
    minWidth: 0,
  },
  statIconWrap: {
    width: "38px",
    height: "38px",
    borderRadius: "12px",
    display: "grid",
    placeItems: "center",
    color: "#9ef3b7",
    background: "linear-gradient(180deg, rgba(25, 58, 33, 0.9), rgba(13, 24, 17, 0.95))",
    border: "1px solid rgba(122, 247, 160, 0.12)",
    flexShrink: 0,
  },
  statRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: "1rem",
    alignItems: "center",
    padding: "0.8rem 0.95rem",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: "14px",
    background: "rgba(255,255,255,0.022)",
  },
  statLabel: {
    color: "#c0cbc3",
    fontSize: "14px",
    lineHeight: 1.3,
  },
  statValue: {
    color: "#f2f8f3",
    fontSize: "20px",
    fontWeight: 700,
  },
  teamRow: {
    display: "flex",
    gap: "1rem",
    alignItems: "start",
  },
  teamLogo: {
    width: "68px",
    height: "68px",
    borderRadius: "18px",
    objectFit: "cover",
    border: "1px solid rgba(74,222,128,0.18)",
  },
  teamLogoFallback: {
    width: "68px",
    height: "68px",
    borderRadius: "18px",
    display: "grid",
    placeItems: "center",
    background: "linear-gradient(180deg, rgba(19, 52, 27, 0.95), rgba(10, 20, 13, 0.98))",
    color: "#dcfce7",
    fontSize: "28px",
    fontWeight: 800,
    border: "1px solid rgba(74,222,128,0.18)",
  },
  detailList: {
    display: "flex",
    flexDirection: "column",
    gap: "0.7rem",
    flex: 1,
  },
  metaRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: "1rem",
    alignItems: "center",
    padding: "0.8rem 0",
    borderBottom: "1px solid rgba(255,255,255,0.08)",
  },
  metaLabel: {
    color: "#bdc9c0",
    fontSize: "14px",
  },
  metaValue: {
    color: "#f2f8f3",
    fontSize: "15px",
    fontWeight: 700,
    textAlign: "right",
  },
  historySection: {
    background: "rgba(9, 16, 11, 0.96)",
    border: "1px solid rgba(255,255,255,0.09)",
    borderRadius: "20px",
    padding: "1.2rem",
  },
  historyList: {
    display: "flex",
    flexDirection: "column",
    gap: "0.85rem",
  },
  historyRow: {
    display: "flex",
    justifyContent: "space-between",
    gap: "1rem",
    alignItems: "start",
    padding: "1rem",
    border: "1px solid rgba(255,255,255,0.07)",
    borderRadius: "14px",
    background: "rgba(255,255,255,0.022)",
    flexWrap: "wrap",
  },
  historyTeams: {
    color: "#f2f8f3",
    fontSize: "16px",
    fontWeight: 700,
  },
  arrow: {
    color: "#7ff0a0",
    margin: "0 5px",
  },
  historyNote: {
    color: "#a7b4ab",
    fontSize: "14px",
    lineHeight: 1.6,
    marginTop: "0.35rem",
  },
  historyDate: {
    color: "#7ff0a0",
    fontSize: "13px",
    fontWeight: 700,
    whiteSpace: "nowrap",
  },
  modal: {
    width: "min(680px, calc(100vw - 2rem))",
  },
  modalHead: {
    display: "flex",
    justifyContent: "space-between",
    gap: "1rem",
    alignItems: "start",
    marginBottom: "1.2rem",
  },
  modalTitle: {
    margin: 0,
    color: "#f2f8f3",
    fontSize: "28px",
  },
  closeButton: {
    background: "transparent",
    border: "none",
    color: "#9aaba0",
    fontSize: "14px",
  },
  field: {
    marginBottom: "1.15rem",
  },
  label: {
    display: "block",
    color: "#d7ddd9",
    fontSize: "14px",
    fontWeight: 600,
    marginBottom: "0.5rem",
  },
  input: {
    width: "100%",
    minHeight: "48px",
    borderRadius: "14px",
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(255,255,255,0.04)",
    color: "#f3f4f6",
    padding: "12px 14px",
  },
  textarea: {
    width: "100%",
    minHeight: "120px",
    borderRadius: "14px",
    border: "1px solid rgba(255,255,255,0.08)",
    background: "rgba(255,255,255,0.04)",
    color: "#f3f4f6",
    padding: "12px 14px",
    resize: "vertical",
    fontFamily: "inherit",
    lineHeight: 1.6,
  },
  fieldHint: {
    marginTop: "0.55rem",
    color: "#9fb1a5",
    fontSize: "13px",
    lineHeight: 1.5,
  },
  unlinkButton: {
    minWidth: "148px",
    border: "1px solid rgba(239,68,68,0.2)",
    borderRadius: "12px",
    background: "rgba(127,29,29,0.18)",
    color: "#fecaca",
    padding: "11px 18px",
    fontSize: "15px",
    fontWeight: 700,
  },
  modalActions: {
    display: "flex",
    justifyContent: "flex-end",
    flexWrap: "wrap",
    gap: "0.8rem",
  },
};
