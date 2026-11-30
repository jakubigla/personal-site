import { motion } from "../motion/main";

// A section is in the HTML from the start; this only marks it revealed the first time it comes
// into view, and the stylesheet plays the fade-and-rise from that mark. Anything the observer
// cannot judge is marked at once, so no content ever waits on it.
const sections = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];

const reveal = (el: Element) => (el as HTMLElement).setAttribute("data-revealed", "");

motion.onVariant((variant) => {
  if (variant !== "full" || !("IntersectionObserver" in window)) {
    sections.forEach(reveal);
    return;
  }
  const observer = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting) continue;
      reveal(target);
      observer.unobserve(target);
    }
  });
  sections.filter((el) => !el.hasAttribute("data-revealed")).forEach((el) => observer.observe(el));
});
