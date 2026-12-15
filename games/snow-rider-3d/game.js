const loading = document.getElementById("loading");
const progressBar = document.getElementById("progress");
const statusText = document.getElementById("status");
const retry = document.getElementById("retry");
retry.addEventListener("click", () => location.reload());

function resizeGame() {
  const module = window.gameInstance?.Module;
  const canvas = module?.canvas;
  if (!canvas || !module.setCanvasSize) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (width > 0 && height > 0 && (canvas.width !== width || canvas.height !== height)) {
    module.setCanvasSize(width, height);
  }
}

window.addEventListener("resize", () => requestAnimationFrame(resizeGame));

function showError() {
  loading.hidden = false;
  progressBar.hidden = true;
  statusText.textContent = "The game could not load. Try again.";
  retry.hidden = false;
}

const loader = document.createElement("script");
loader.src = "Build/UnityLoader.js";
loader.onerror = showError;
loader.onload = () => {
  try {
    window.gameInstance = UnityLoader.instantiate("gameContainer", "Build/SnowRider3D-gd-1.json", {
      onProgress(instance, progress) {
        progressBar.value = progress;
        statusText.textContent = progress < 0.9 ? `Loading game… ${Math.round(progress * 100)}%` : "Starting game…";
      },
      Module: {
        onRuntimeInitialized() {
          loading.hidden = true;
          window.SendMessage = window.gameInstance.SendMessage;
          resizeGame();
          document.querySelector("canvas")?.focus();
        },
        onAbort: showError
      }
    });
  } catch (error) {
    console.error(error);
    showError();
  }
};
document.head.appendChild(loader);
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    window.parent.postMessage({ type: "snow-rider-exit-fullscreen" }, location.origin);
  }
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(event.code)) event.preventDefault();
});
