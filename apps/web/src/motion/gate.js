// Act 1 gate (ADR-0004): a classic same-origin script in the head, well under 1 KB, that decides
// before first paint whether Act 1 plays. It only reads; Act 1 itself records the visit in
// sessionStorage when it starts. A link to a section (a hash) goes there, not to the opening.
// Low-power devices are judged by the engine, which switches the page to the reduced variant.
(function (d) {
  let seen;
  try {
    seen = sessionStorage.getItem("act1-seen");
  } catch {
    seen = "1";
  }
  if (!seen && !location.hash && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    d.documentElement.dataset.act1 = "on";
  }
})(document);
