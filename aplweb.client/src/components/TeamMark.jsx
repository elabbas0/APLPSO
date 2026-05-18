import AutoFitText from "./AutoFitText";
import { getTeamMark } from "../lib/teamBranding";

export default function TeamMark({
  teamName = "",
  teamAbbreviation = "",
  color = "#dcfce7",
  maxFontSize = 24,
  minFontSize = 10,
  style = {},
  textStyle = {},
}) {
  const mark = getTeamMark({ teamName, teamAbbreviation });

  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "grid",
        placeItems: "center",
        ...style,
      }}
    >
      <AutoFitText
        text={mark}
        maxFontSize={maxFontSize}
        minFontSize={minFontSize}
        style={{
          color,
          fontWeight: 800,
          lineHeight: 1,
          letterSpacing: "0.06em",
          textAlign: "center",
          ...textStyle,
        }}
      />
    </div>
  );
}
