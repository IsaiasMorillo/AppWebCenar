(() => {
  const icon = (name) => `<svg class="icon" aria-hidden="true"><use href="/img/icons.svg#${name}"></use></svg>`;
  const links = [...document.querySelectorAll(".sidebar-links .nav-link")];
  const current = links
    .filter((link) => location.pathname === link.pathname || location.pathname.startsWith(`${link.pathname}/`))
    .sort((a, b) => b.pathname.length - a.pathname.length)[0];
  if (current) {
    current.classList.add("active");
    current.setAttribute("aria-current", "page");
  }

  document.querySelectorAll("label.form-label:not([for])").forEach((label, index) => {
    const input = label.parentElement.querySelector("input, select, textarea");
    if (!input) return;
    if (!input.id) input.id = `field-${index}`;
    label.htmlFor = input.id;
  });

  document.querySelectorAll('input[type="password"]').forEach((input) => {
    const wrapper = document.createElement("div");
    wrapper.className = "password-field";
    input.before(wrapper);
    wrapper.append(input);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "password-toggle";
    toggle.setAttribute("aria-label", "Mostrar contraseña");
    toggle.setAttribute("aria-pressed", "false");
    toggle.innerHTML = icon("eye");
    toggle.addEventListener("click", () => {
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      toggle.setAttribute("aria-pressed", String(visible));
      toggle.setAttribute("aria-label", visible ? "Ocultar contraseña" : "Mostrar contraseña");
    });
    wrapper.append(toggle);
  });

  const search = document.querySelector("[data-category-search]");
  if (search) {
    const normalize = (value) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
    const categories = [...document.querySelectorAll("[data-category]")];
    search.addEventListener("input", () => {
      const term = normalize(search.value.trim());
      categories.forEach((category) => {
        category.hidden = !normalize(category.dataset.category).includes(term);
      });
      document.querySelector("[data-category-empty]").hidden = categories.some((category) => !category.hidden);
    });
  }

  document.querySelectorAll('input[type="file"][accept="image/*"]').forEach((input) => {
    let preview = input.parentElement.querySelector("img");
    let url;
    const original = preview?.getAttribute("src");
    input.addEventListener("change", () => {
      if (url) URL.revokeObjectURL(url);
      const file = input.files[0];
      if (!file || !file.type.startsWith("image/")) {
        if (preview) {
          if (original) preview.src = original;
          else preview.removeAttribute("src");
          preview.hidden = !original;
        }
        return;
      }
      if (!preview) {
        preview = document.createElement("img");
        preview.className = "upload-preview";
        preview.alt = "Vista previa de la imagen seleccionada";
        input.before(preview);
      }
      url = URL.createObjectURL(file);
      preview.src = url;
      preview.hidden = false;
    });
  });

  document.querySelectorAll("img").forEach((image) => {
    const fallback = () => {
      if (!image.src.endsWith("/img/placeholder.svg")) image.src = "/img/placeholder.svg";
    };
    image.addEventListener("error", fallback);
    if (image.complete && image.naturalWidth === 0) fallback();
  });

  document.addEventListener("submit", (event) => {
    const form = event.target;
    if (event.defaultPrevented || form.method.toLowerCase() !== "post") return;
    if (form.dataset.submitting) {
      event.preventDefault();
      return;
    }
    form.dataset.submitting = "true";
    if (event.submitter) {
      event.submitter.disabled = true;
      event.submitter.setAttribute("aria-busy", "true");
      event.submitter.classList.add("is-submitting");
    }
  });
  window.addEventListener("pageshow", () => {
    document.querySelectorAll("[data-submitting]").forEach((form) => {
      delete form.dataset.submitting;
      form.querySelectorAll('[aria-busy="true"]').forEach((button) => {
        button.disabled = false;
        button.removeAttribute("aria-busy");
        button.classList.remove("is-submitting");
      });
    });
  });
})();
