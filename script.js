
class NewsApp {
  constructor() {
    // Add your NewsAPI key here
    this.API_KEY = CONFIG.NEWSAPI_KEY;
    this.BASE_URL = "https://newsapi.org/v2";

    this.state = {
      category: "general",
      page: 1,
      loading: false,
      query: "",
      articles: [],
      totalResults: Infinity,
    };

    this.searchTimeout = null;
    this.abortController = null;
    this.requestId = 0;

    this.init();
  }

  // =========================
  // INITIALIZATION
  // =========================

  init() {
    this.setupTheme();
    this.setupEvents();
    this.updateFooterYear();
    this.loadNews();
  }

  // =========================
  // THEME SETUP
  // =========================

  setupTheme() {
    const theme = localStorage.getItem("theme") || "light";

    document.documentElement.setAttribute("data-theme", theme);

    const themeIcon = document.getElementById("themeIcon");
    const themeToggle = document.getElementById("themeToggle");

    if (themeIcon) {
      themeIcon.textContent = theme === "dark" ? "☀️" : "🌙";
    }

    if (themeToggle) {
      themeToggle.onclick = () => {
        const current = document.documentElement.getAttribute("data-theme");

        const newTheme = current === "dark" ? "light" : "dark";

        document.documentElement.setAttribute("data-theme", newTheme);

        localStorage.setItem("theme", newTheme);

        if (themeIcon) {
          themeIcon.textContent =
            newTheme === "dark" ? "☀️" : "🌙";
        }
      };
    }
  }

  // =========================
  // EVENT LISTENERS
  // =========================

  setupEvents() {
    // Category buttons
    document.querySelectorAll(".category-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const category = this.normalizeCategory(
          btn.dataset.category
        );

        this.changeCategory(category);
      });
    });

    // Search functionality
    const searchBox = document.querySelector(".search-box");

    if (searchBox) {
      searchBox.addEventListener("input", (e) => {
        this.search(e.target.value);
      });
    }

    // Infinite scrolling
    window.addEventListener("scroll", () => {
      const {
        scrollTop,
        scrollHeight,
        clientHeight
      } = document.documentElement;

      if (
        scrollTop + clientHeight >= scrollHeight - 1000 &&
        !this.state.loading
      ) {
        if (
          this.state.articles.length <
          this.state.totalResults
        ) {
          this.loadMore();
        } else {
          this.showEndMessage();
        }
      }
    });

    // News card click
    document.addEventListener("click", (e) => {
      const card = e.target.closest(".news-card");

      if (card && card.dataset.url) {
        window.open(card.dataset.url, "_blank", "noopener,noreferrer");
      }
    });

    // Footer category links
    document.querySelectorAll("[data-footer-category]").forEach((link) => {
      link.addEventListener("click", (event) => {
        event.preventDefault();

        const category = this.normalizeCategory(
          link.dataset.footerCategory
        );

        this.changeCategory(category);

        document.getElementById("newsGrid")?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      });
    });
  }

  // =========================
  // CATEGORY NORMALIZATION
  // =========================

  normalizeCategory(category) {
    if (category === "entertaiment") {
      return "entertainment";
    }

    return category;
  }

  // =========================
  // CHANGE CATEGORY
  // =========================

  changeCategory(category) {
    category = this.normalizeCategory(category);

    if (
      category === this.state.category &&
      !this.state.query
    ) {
      return;
    }

    // Cancel pending search
    clearTimeout(this.searchTimeout);

    // Clear search input
    const searchBox = document.querySelector(".search-box");

    if (searchBox) {
      searchBox.value = "";
    }

    // Update active category button
    document.querySelectorAll(".category-btn").forEach((btn) => {
      const btnCategory = this.normalizeCategory(
        btn.dataset.category
      );

      btn.classList.toggle(
        "active",
        btnCategory === category
      );
    });

    // Reset previous data and requests
    this.resetState({
      category,
      query: "",
    });

    this.loadNews();

    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }

  // =========================
  // SEARCH FUNCTIONALITY
  // =========================

  search(query) {
    clearTimeout(this.searchTimeout);

    this.searchTimeout = setTimeout(() => {
      const cleanedQuery = query.trim();

      // Reset previous request and results
      this.resetState({
        query: cleanedQuery,
        category: this.state.category,
      });

      // Load news for current category if search is empty
      this.loadNews();

    }, 600);
  }

  // =========================
  // RESET STATE
  // =========================

  resetState(updates = {}) {
    // Cancel previous API request
    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    // Invalidate previous requests
    this.requestId++;

    this.state = {
      ...this.state,
      ...updates,
      page: 1,
      articles: [],
      totalResults: Infinity,
      loading: false,
    };

    const grid = document.getElementById("newsGrid");

    if (grid) {
      grid.innerHTML = "";
    }

    this.hideEndMessage();
    this.hideError();
    this.toggleLoading(false);
  }

  // =========================
  // BUILD API URL
  // =========================

  buildUrl(page = this.state.page) {
    const params = new URLSearchParams({
      apiKey: this.API_KEY,
      page: String(page),
      pageSize: "20",
      language: "en",
    });

    // Search specific news
    if (this.state.query.trim()) {
      const query = this.state.query.trim();

      params.set("qInTitle", `"${query}"`);
      params.set("sortBy", "relevancy");

      return `${this.BASE_URL}/everything?${params.toString()}`;
    }

    // Category news
    params.set("country", "us");
    params.set("category", this.state.category);

    return `${this.BASE_URL}/top-headlines?${params.toString()}`;
  }

  // =========================
  // LOAD NEWS
  // =========================

  async loadNews() {
    if (this.state.loading) return;

    this.hideEndMessage();
    this.hideError();

    const controller = new AbortController();

    this.abortController = controller;

    const currentRequest = ++this.requestId;

    this.toggleLoading(true);

    try {
      const url = this.buildUrl(1);

      const response = await fetch(url, {
        signal: controller.signal,
      });

      const data = await response.json();

      // Ignore outdated responses
      if (currentRequest !== this.requestId) return;

      if (!response.ok || data.status !== "ok") {
        throw new Error(
          data.message || "Failed to fetch news."
        );
      }

      if (data.articles && data.articles.length > 0) {
        this.state.articles = data.articles;
        this.state.totalResults = data.totalResults;

        this.state.page = 1;

        this.renderNews(data.articles);

      } else {
        this.state.articles = [];
        this.state.totalResults = 0;

        this.showError(
          "No news found. Try another search."
        );
      }

    } catch (error) {
      if (error.name === "AbortError") return;

      if (currentRequest === this.requestId) {
        console.error(error);

        this.showError(
          error.message || "Failed to fetch news. Please try again."
        );
      }

    } finally {
      if (currentRequest === this.requestId) {
        this.toggleLoading(false);
        this.abortController = null;
      }
    }
  }

  // =========================
  // LOAD MORE NEWS
  // =========================

  async loadMore() {
    if (this.state.loading) return;

    if (
      this.state.articles.length >=
      this.state.totalResults
    ) {
      this.showEndMessage();
      return;
    }

    const nextPage = this.state.page + 1;

    const controller = new AbortController();

    this.abortController = controller;

    const currentRequest = ++this.requestId;

    this.toggleLoading(true);

    try {
      const url = this.buildUrl(nextPage);

      const response = await fetch(url, {
        signal: controller.signal,
      });

      const data = await response.json();

      if (currentRequest !== this.requestId) return;

      if (!response.ok || data.status !== "ok") {
        throw new Error(
          data.message || "Failed to load more news."
        );
      }

      if (data.articles && data.articles.length > 0) {
        this.state.page = nextPage;

        this.state.articles.push(...data.articles);

        this.state.totalResults = data.totalResults;

        this.renderNews(data.articles, true);

        if (
          this.state.articles.length >=
          this.state.totalResults
        ) {
          this.showEndMessage();
        }

      } else {
        this.showEndMessage();
      }

    } catch (error) {
      if (error.name === "AbortError") return;

      if (currentRequest === this.requestId) {
        console.error(error);

        this.showError(
          "Unable to load more news. Please try again."
        );
      }

    } finally {
      if (currentRequest === this.requestId) {
        this.toggleLoading(false);
        this.abortController = null;
      }
    }
  }

  // =========================
  // RENDER NEWS
  // =========================

  renderNews(articles, append = false) {
    const grid = document.getElementById("newsGrid");

    if (!grid) return;

    if (!append) {
      grid.innerHTML = "";
    }

    articles.forEach((article) => {
      const card = document.createElement("div");

      card.className = "news-card";

      card.dataset.url = article.url || "";

      // News image
      if (article.urlToImage) {
        const img = document.createElement("img");

        img.src = article.urlToImage;
        img.alt = article.title || "News image";
        img.className = "news-image";
        img.loading = "lazy";

        img.onerror = () => {
          const fallback = document.createElement("div");

          fallback.className = "news-image default-image";
          fallback.textContent = "YOUR NEWS";

          img.replaceWith(fallback);
        };

        card.appendChild(img);

      } else {
        const fallback = document.createElement("div");

        fallback.className = "news-image default-image";
        fallback.textContent = "YOUR NEWS";

        card.appendChild(fallback);
      }

      // News content
      const content = document.createElement("div");

      content.className = "news-content";

      // Title
      const title = document.createElement("h3");

      title.className = "news-title";
      title.textContent = article.title || "Untitled news";

      // Description
      const description = document.createElement("p");

      description.className = "news-description";

      description.textContent =
        article.description || "No description available.";

      // Metadata
      const meta = document.createElement("div");

      meta.className = "news-meta";

      const source = document.createElement("span");

      source.className = "news-source";

      source.textContent =
        article.source?.name || "Unknown source";

      const date = document.createElement("span");

      date.className = "news-date";

      date.textContent = article.publishedAt
        ? new Date(article.publishedAt).toLocaleDateString(
            "en-US",
            {
              month: "short",
              day: "numeric",
              year: "numeric",
            }
          )
        : "";

      meta.append(source, date);

      content.append(title, description, meta);

      card.appendChild(content);

      grid.appendChild(card);
    });
  }

  // =========================
  // ERROR MESSAGE
  // =========================

  showError(message) {
    const error = document.getElementById("error");

    if (!error) return;

    error.textContent = message;
    error.style.display = "block";
  }

  hideError() {
    const error = document.getElementById("error");

    if (error) {
      error.style.display = "none";
      error.textContent = "";
    }
  }

  // =========================
  // END MESSAGE
  // =========================

  showEndMessage() {
    const endMessage = document.getElementById("endMessage");

    if (endMessage) {
      endMessage.style.display = "block";
    }
  }

  hideEndMessage() {
    const endMessage = document.getElementById("endMessage");

    if (endMessage) {
      endMessage.style.display = "none";
    }
  }

  // =========================
  // LOADING
  // =========================

  toggleLoading(show) {
    this.state.loading = show;

    const loading = document.getElementById("loading");

    if (loading) {
      loading.style.display = show ? "block" : "none";
    }
  }

  // =========================
  // FOOTER YEAR
  // =========================

  updateFooterYear() {
    const footerYear = document.getElementById("footerYear");

    if (footerYear) {
      footerYear.textContent = new Date().getFullYear();
    }
  }
}

// =========================
// START APPLICATION
// =========================

document.addEventListener("DOMContentLoaded", () => {
  new NewsApp();
});


