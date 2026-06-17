function getTheme() {
  return localStorage.getItem("preferred-theme") || "lemonade";
}

function saveTheme(theme) {
  localStorage.setItem("preferred-theme", theme);
}

function applyTheme(theme) {
  var appElement = document.getElementById("app");
  if (appElement) {
    appElement.setAttribute("data-theme", theme);
  }

  var chatWidget = document.getElementById("chat-widget");
  if (chatWidget) {
    chatWidget.setAttribute("data-theme", theme);
  }

  var sunIcon = document.getElementById("sun-icon");
  var moonIcon = document.getElementById("moon-icon");

  if (sunIcon && moonIcon) {
    if (theme === "dim") {
      sunIcon.classList.remove("hidden");
      moonIcon.classList.add("hidden");
    } else {
      sunIcon.classList.add("hidden");
      moonIcon.classList.remove("hidden");
    }
  }
}

function toggleTheme() {
  var currentTheme = getTheme();
  var newTheme;

  if (currentTheme === "lemonade") {
    newTheme = "dim";
  } else {
    newTheme = "lemonade";
  }

  saveTheme(newTheme);
  applyTheme(newTheme);
}

document.addEventListener("DOMContentLoaded", function() {
  var savedTheme = getTheme();
  applyTheme(savedTheme);
});
