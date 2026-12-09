const slides = Array.from(document.querySelectorAll(".slide"));
const builds = slides.map((slide) => Array.from(slide.querySelectorAll("[data-build]")));
const lastBuilds = builds.map((elements) => Math.max(1, ...elements.map((element) => Number(element.dataset.build))));
const pageNumbers = slides.map((slide) => Array.from(slide.querySelectorAll("[data-page-number]")));
const lastPage = pageNumbers.flat().at(-1).textContent;
const stage = document.querySelector(".stage");
const controls = document.querySelector(".controls");
const previous = document.querySelector("#previous");
const next = document.querySelector("#next");
const count = document.querySelector("#count");
const announcement = document.querySelector("#announcement");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const audienceSlide = document.querySelector(".audience-slide");
const viewCounts = Array.from(audienceSlide.querySelectorAll("[data-view-count]"), (element) => ({
  element,
  total: Number(element.textContent.replaceAll(",", "")),
}));
const viewCountFormat = new Intl.NumberFormat("ko-KR");
let current = 0;
let currentBuild = 1;
let departure;
let viewCountFrame;

function finishViewCounts() {
  if (viewCountFrame !== undefined) cancelAnimationFrame(viewCountFrame);
  viewCountFrame = undefined;
  for (const { element, total } of viewCounts) {
    element.textContent = viewCountFormat.format(total);
  }
}

function startViewCounts() {
  if (reduceMotion.matches) return;

  const revealDelay = 330;
  const duration = 1250;
  const start = performance.now() + revealDelay;
  for (const { element } of viewCounts) element.textContent = "0";

  function tick(now) {
    if (reduceMotion.matches || now >= start + duration) {
      finishViewCounts();
      return;
    }
    const progress = Math.max(0, (now - start) / duration);
    const eased = 1 - (1 - progress) ** 3;
    for (const { element, total } of viewCounts) {
      element.textContent = viewCountFormat.format(Math.floor(total * eased));
    }
    viewCountFrame = requestAnimationFrame(tick);
  }

  viewCountFrame = requestAnimationFrame(tick);
}

function updateControls() {
  const slide = slides[current];
  const lastBuild = lastBuilds[current];
  previous.setAttribute("aria-disabled", current === 0 && currentBuild === 1);
  next.setAttribute("aria-disabled", current === slides.length - 1 && currentBuild === lastBuild);
  const titleId = slide.getAttribute("aria-labelledby");
  const title = document.getElementById(titleId).innerText.replace(/\s+/g, " ").trim();
  const page = pageNumbers[current].find((element) => !element.hidden)?.textContent;
  const label = page ? `${page} / ${lastPage}` : slide.dataset.controlLabel ?? title;
  count.textContent = lastBuild > 1 ? `${label} · ${currentBuild}/${lastBuild}` : label;
  const buildStatus = lastBuild > 1 ? ` ${lastBuild}단계 중 ${currentBuild}단계.` : "";
  announcement.textContent = page ? `${Number(page)}쪽.${buildStatus} ${title}` : title;
}

function showBuild() {
  slides[current].dataset.currentBuild = String(currentBuild);
  for (const element of builds[current]) {
    const first = Number(element.dataset.build);
    const last = Number(element.dataset.buildThrough ?? Infinity);
    element.toggleAttribute("hidden", currentBuild < first || currentBuild > last);
  }
}

function finishDeparture() {
  if (!departure) return;

  const { slide, animation } = departure;
  departure = undefined;
  slide.hidden = true;
  slide.inert = false;
  slide.classList.remove("is-leaving", "is-arriving", "is-wiping", "is-continuing", "is-continuous");
  animation.cancel();
}

function transitionTo(index) {
  finishDeparture();
  const outgoing = slides[current];
  if (reduceMotion.matches) {
    outgoing.hidden = true;
    return;
  }

  const incoming = slides[index];
  const wipe = outgoing.classList.contains("cover") && incoming.classList.contains("theme");
  const sharedObservation = outgoing.classList.contains("evidence-observation") && incoming.classList.contains("evidence-observation");
  const previousBackground = getComputedStyle(outgoing).getPropertyValue("--slide-background");
  stage.style.setProperty("--previous-background", previousBackground);
  incoming.classList.add("is-arriving");
  incoming.classList.toggle("is-wiping", wipe);
  incoming.classList.toggle("is-continuous", sharedObservation);
  outgoing.classList.toggle("is-continuing", sharedObservation);
  outgoing.classList.add("is-leaving");
  outgoing.inert = true;

  const animation = outgoing.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: wipe ? 450 : 275,
    easing: "ease-out",
    fill: "forwards",
  });
  departure = { slide: outgoing, animation };
  animation.onfinish = () => {
    if (departure?.animation === animation) finishDeparture();
  };
}

function move(direction) {
  const nextBuild = currentBuild + direction;
  if (nextBuild >= 1 && nextBuild <= lastBuilds[current]) {
    currentBuild = nextBuild;
  } else {
    const index = current + direction;
    if (index < 0 || index >= slides.length) return;

    if (slides[current] === audienceSlide) finishViewCounts();
    transitionTo(index);
    current = index;
    currentBuild = direction > 0 ? 1 : lastBuilds[current];
    if (slides[current] === audienceSlide && currentBuild === 1) startViewCounts();
  }

  showBuild();
  slides[current].hidden = false;
  updateControls();
}

previous.addEventListener("click", () => move(-1));
next.addEventListener("click", () => move(1));

const navigationSteps = new Map([
  ["ArrowLeft", -1], ["ArrowUp", -1], ["PageUp", -1],
  ["ArrowRight", 1], ["ArrowDown", 1], ["PageDown", 1], [" ", 1],
]);

document.addEventListener("keydown", (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.defaultPrevented) return;
  if (event.target.closest("button") && event.key === " ") return;
  const direction = navigationSteps.get(event.key);
  if (!direction) return;

  event.preventDefault();
  if (!event.repeat) move(direction);
});

controls.hidden = false;
updateControls();
