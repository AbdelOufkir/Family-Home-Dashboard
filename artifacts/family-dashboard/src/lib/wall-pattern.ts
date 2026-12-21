import type { DailyTheme } from "./daily-theme";

// Small repeating vectors, drawn once per theme. Keep ornament out of text panels.
function radial(n: number, path: string) {
  return Array.from({ length: n }, (_, i) =>
    `<path transform="rotate(${360 * i / n} 80 80)" d="${path}"/>`).join("");
}

const motifs = {
  arches: '<path d="M0 160V80Q0 40 80 0Q160 40 160 80V160M10 160V83Q10 46 80 12Q150 46 150 83V160M80 0V62"/>',
  zellige: radial(4, "M0 0H47L80 33L113 0H160M0 33L33 0M0 47L33 80L0 113") +
    '<path d="M33 33H127V127H33ZM13 80L80 13L147 80L80 147Z"/>',
  tulips: '<path d="M0 160Q0 80 80 144Q160 80 160 160M80 160V91Q40 82 49 33L65 55L80 15L95 55L111 33Q120 82 80 91ZM65 55Q68 76 80 91Q92 76 95 55M80 140Q75 94 22 74Q32 114 80 140Q128 114 138 74Q85 94 80 140Z"/>',
  lattice: radial(4, "M0 0L40 40L80 0L120 40L160 0M40 40L80 80L120 40M12 0L40 28L68 0"),
  garden: radial(4, "M0 80C0 15 64 12 53 49C48 64 22 59 31 42M80 80Q52 38 80 0Q108 38 80 80Z"),
  rosette: radial(12, "M80 62L63 31L80 4L97 31ZM80 22L67 31L80 47L93 31Z") +
    '<circle cx="80" cy="80" r="77"/>',
  stars: radial(8, "M80 6L94 46L80 64L66 46ZM80 6V0") +
    '<path d="M0 25L10 10L25 0M135 0L150 10L160 25M0 135L10 150L25 160M135 160L150 150L160 135"/>',
};

export function tile(theme: DailyTheme) {
  const { motif, hue, trim } = theme;
  const y = motif === "arches" ? 84 : 80;
  const ornament = motif === "tulips" ? "" :
    `<g transform="translate(80 ${y})"><rect x="-13" y="-13" width="26" height="26"/>
      <rect x="-13" y="-13" width="26" height="26" transform="rotate(45)"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" fill="none" stroke-width="1.8" stroke-linejoin="round">
    <g stroke="hsl(${hue},50%,49%)">${motifs[motif]}</g>
    <g stroke="hsl(${trim},70%,53%)" fill="hsl(${trim},70%,53%)" fill-opacity=".2">
      ${ornament}<path d="M0 12L12 0H0ZM148 0L160 12V0ZM160 148L148 160H160ZM12 160L0 148V160Z"/>
    </g></svg>`;
}
