(function () {
  "use strict";

  const ROUTES = {
    home: "view-home",
    cpu: "view-cpu",
    page: "view-page",
    dbms: "view-dbms"
  };

  const routeTitles = {
    home: "Dashboard",
    cpu: "CPU Scheduling",
    page: "Page Replacement",
    dbms: "Relational Algebra"
  };

  const loadedModules = new Set();

  function toast(message, type = "info") {
    const region = document.getElementById("toast-region");
    if (!region) return;

    const item = document.createElement("div");
    item.className = `toast${type === "error" ? " error" : ""}`;
    item.setAttribute("role", type === "error" ? "alert" : "status");
    item.textContent = message;
    region.appendChild(item);

    window.setTimeout(() => {
      item.remove();
    }, 3200);
  }

  function closeMobileSidebar() {
    const sidebar = document.getElementById("sidebar");
    const scrim = document.getElementById("sidebar-scrim");
    const menuButton = document.getElementById("menu-button");
    if (!sidebar || !scrim || !menuButton) return;

    sidebar.classList.remove("open");
    scrim.classList.remove("visible");
    menuButton.setAttribute("aria-expanded", "false");
  }

  function toggleMobileSidebar() {
    const sidebar = document.getElementById("sidebar");
    const scrim = document.getElementById("sidebar-scrim");
    const menuButton = document.getElementById("menu-button");
    if (!sidebar || !scrim || !menuButton) return;

    const open = !sidebar.classList.contains("open");
    sidebar.classList.toggle("open", open);
    scrim.classList.toggle("visible", open);
    menuButton.setAttribute("aria-expanded", String(open));
  }

  function setTheme(theme) {
    const root = document.documentElement;
    const label = document.querySelector(".theme-label");
    const icon = document.querySelector(".theme-icon");
    const metaTheme = document.querySelector('meta[name="theme-color"]');

    root.setAttribute("data-theme", theme);
    localStorage.setItem("cs-lab-theme", theme);
    if (label) label.textContent = theme === "dark" ? "Light" : "Dark";
    if (icon) icon.textContent = theme === "dark" ? "☼" : "☾";
    if (metaTheme) metaTheme.setAttribute("content", theme === "dark" ? "#0B1120" : "#F5F8FC");
  }

  function initializeTheme() {
    const saved = localStorage.getItem("cs-lab-theme");
    const preferred = window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    setTheme(saved || preferred);

    document.getElementById("theme-toggle")?.addEventListener("click", () => {
      const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      setTheme(next);
      toast(`${next === "dark" ? "Dark" : "Light"} theme enabled`);
    });
  }

  async function initializeRouteModule(route) {
    if (route === "cpu" && !loadedModules.has("cpu")) {
      try {
        const module = await import("./cpu-scheduling.js");
        module.initializeCpuScheduling();
        loadedModules.add("cpu");
      } catch (error) {
        if (error?.name !== "TypeError") {
          console.warn("CPU module could not be initialized.", error);
        }
      }
    }

    if (route === "page" && !loadedModules.has("page")) {
      try {
        const module = await import("./page-replacement.js");
        module.initializePageReplacement();
        loadedModules.add("page");
      } catch (error) {
        if (error?.name !== "TypeError") {
          console.warn("Page replacement module could not be initialized.", error);
        }
      }
    }

    if (route === "dbms" && !loadedModules.has("dbms")) {
      try {
        const module = await import("./relational-algebra.js");
        module.initializeRelationalAlgebra();
        loadedModules.add("dbms");
      } catch (error) {
        if (error?.name !== "TypeError") {
          console.warn("Relational algebra module could not be initialized.", error);
        }
      }
    }
  }

  function navigate(route, updateHash = true) {
    const normalizedRoute = Object.prototype.hasOwnProperty.call(ROUTES, route) ? route : "home";
    if (updateHash && window.location.hash !== `#${normalizedRoute}`) {
      window.location.hash = normalizedRoute;
      return;
    }

    Object.entries(ROUTES).forEach(([name, viewId]) => {
      const view = document.getElementById(viewId);
      if (!view) return;
      const active = name === normalizedRoute;
      view.hidden = !active;
      view.classList.toggle("view-enter", active);
      if (active) {
        view.classList.remove("view-enter");
        void view.offsetWidth;
        view.classList.add("view-enter");
      }
    });

    document.querySelectorAll(".nav-link[data-route]").forEach((link) => {
      link.classList.toggle("active", link.dataset.route === normalizedRoute);
    });

    const title = document.getElementById("active-title");
    if (title) title.textContent = routeTitles[normalizedRoute];
    document.title = `${routeTitles[normalizedRoute]} — CS Lab Visualizer`;
    closeMobileSidebar();
    initializeRouteModule(normalizedRoute);

    const workspace = document.querySelector(".workspace");
    if (workspace) workspace.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleHashChange() {
    const route = window.location.hash.replace(/^#/, "") || "home";
    navigate(route, false);
  }

  function initializeFilters() {
    document.querySelectorAll(".filter-tab").forEach((tab) => {
      tab.addEventListener("click", () => {
        document.querySelectorAll(".filter-tab").forEach((item) => item.classList.remove("active"));
        tab.classList.add("active");

        const filter = tab.dataset.filter;
        document.querySelectorAll(".module-card").forEach((card) => {
          card.hidden = filter !== "all" && card.dataset.category !== filter;
        });
      });
    });
  }

  function initializeNavigation() {
    document.querySelectorAll(".nav-link[data-route], .brand, a[href^='#']:not(.nav-link)").forEach((link) => {
      link.addEventListener("click", (event) => {
        const href = link.getAttribute("href");
        if (!href || !href.startsWith("#")) return;
        event.preventDefault();
        window.location.hash = href.slice(1);
      });
    });

    document.getElementById("menu-button")?.addEventListener("click", toggleMobileSidebar);
    document.getElementById("sidebar-scrim")?.addEventListener("click", closeMobileSidebar);
    window.addEventListener("hashchange", handleHashChange);
  }

  window.CSLab = Object.freeze({
    toast,
    navigate
  });

  document.addEventListener("DOMContentLoaded", () => {
    initializeTheme();
    initializeFilters();
    initializeNavigation();
    handleHashChange();
  });
})();
