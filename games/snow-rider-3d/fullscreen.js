const stage = document.getElementById("game-stage");
const gameFrame = document.getElementById("game");
const fullscreenButton = document.getElementById("fullscreen");
const exitFullscreenButton = document.getElementById("exit-fullscreen");
const fullscreenStatus = document.getElementById("fullscreen-status");
let expanded = false;
let nativeFullscreen = false;
let previousScrollY = 0;

function setExpanded(value) {
  expanded = value;
  stage.classList.toggle("is-expanded", value);
  document.body.classList.toggle("game-expanded", value);
  fullscreenButton.setAttribute("aria-expanded", String(value));
  if (value) {
    gameFrame.contentWindow.focus();
  } else {
    fullscreenButton.focus({ preventScroll: true });
    window.scrollTo(0, previousScrollY);
  }
}

fullscreenButton.addEventListener("click", async () => {
  if (expanded) return;
  previousScrollY = window.scrollY;
  fullscreenStatus.textContent = "";
  // Always fill the available window, including browsers that deny native fullscreen.
  setExpanded(true);
  if (stage.requestFullscreen && document.fullscreenEnabled !== false) {
    try {
      await stage.requestFullscreen();
      nativeFullscreen = document.fullscreenElement === stage;
    } catch {
      // The full-window layout remains usable when the host rejects this request.
    }
  }
});

async function exitFullscreen() {
  if (!expanded) return;
  if (document.fullscreenElement === stage) {
    try {
      await document.exitFullscreen();
    } catch {
      fullscreenStatus.textContent = "Press Escape to leave fullscreen.";
      return;
    }
  }
  nativeFullscreen = false;
  setExpanded(false);
}

exitFullscreenButton.addEventListener("click", exitFullscreen);
document.addEventListener("fullscreenchange", () => {
  if (document.fullscreenElement === stage) {
    nativeFullscreen = true;
  } else if (nativeFullscreen) {
    nativeFullscreen = false;
    setExpanded(false);
  }
});
window.addEventListener("keydown", event => {
  if (event.key === "Escape") exitFullscreen();
});
window.addEventListener("message", event => {
  if (event.origin === location.origin && event.source === gameFrame.contentWindow &&
      event.data?.type === "snow-rider-exit-fullscreen") {
    exitFullscreen();
  }
});
