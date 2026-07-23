/**
 * ═══════════════════════════════════════════════════════════════
 *   MARRERO PRODUCTIONS — script.js
 *   Lógica de: navegación, carrusel, Drive API, scroll reveals
 * ═══════════════════════════════════════════════════════════════
 */

// ══════════════════════════════════════
//   CONFIGURACIÓN — edita SOLO este bloque
// ══════════════════════════════════════

/**
 * API_KEY: Tu clave de Google Drive API v3.
 *   - Ve a https://console.cloud.google.com/
 *   - Crea un proyecto → Habilita "Google Drive API"
 *   - Credenciales → Crear credenciales → Clave de API
 *   - Restringe la clave a "Google Drive API" por seguridad
 */
const API_KEY = "AIzaSyDfnETV2SHde32Tp8eqxP-i6SwCZHXrnT0";

/**
 * FOLDER_ID: El ID de tu carpeta pública de Google Drive.
 *   - Abre la carpeta en Drive
 *   - Copia el ID de la URL: drive.google.com/drive/folders/[ESTE_ES_EL_ID]
 *   - La carpeta DEBE estar compartida como "Cualquier persona con el enlace puede ver"
 */
const FOLDER_ID = "1jim4Ea8BsUbMSaYVXMxd_jRw2tQaNSzZ";

/** 1w69brE4h0L-RYUGCgbBc1rW-uU8hVos9 */

/**
 * INTERVALO: Milisegundos entre slides (los videos pausan el autoplay
 * hasta que terminan su reproducción).
 */
const INTERVALO = 6000;

/**
 * DESCRIPCIONES: Texto opcional para cada archivo por nombre exacto.
 * Si un archivo no tiene entrada aquí, el overlay mostrará solo
 * el badge de tipo (para videos) o nada (para imágenes).
 */
const DESCRIPCIONES = {
  // "nombre-exacto-del-archivo.jpg": "Descripción que aparecerá en pantalla",
  // "video-promo.mp4": "Conoce nuestros nuevos servicios",
};

// ══════════════════════════════════════
//   TIPOS MIME SOPORTADOS
// ══════════════════════════════════════
const MIME_IMAGENES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
const MIME_VIDEOS   = ["video/mp4", "video/quicktime", "video/x-msvideo", "video/webm"];

// ══════════════════════════════════════
//   REFERENCIAS AL DOM DEL CARRUSEL
// ══════════════════════════════════════
const track  = document.getElementById("track");
const dotsEl = document.getElementById("dots");
const progEl = document.getElementById("progress");

// Estado interno del carrusel
let current          = 0;
let total            = 0;
let timerInterval    = null;
let animFrame        = null;
let t0               = null;
let pausadoPorVideo  = false;

// ══════════════════════════════════════════════════════════════
//   1. CARGAR LISTA DE ARCHIVOS DESDE GOOGLE DRIVE API v3
// ══════════════════════════════════════════════════════════════

/**
 * Consulta la Drive API para listar imágenes y videos dentro de FOLDER_ID.
 * Usa mimeType como filtro para obtener solo los archivos compatibles.
 * @returns {Promise<Array>} Array de objetos {id, name, mimeType}
 */
async function cargarLista() {
  const mimes = [...MIME_IMAGENES, ...MIME_VIDEOS]
    .map(m => `mimeType='${m}'`)
    .join(" or ");

  const query = `'${FOLDER_ID}' in parents and (${mimes}) and trashed=false`;
  const fields = "files(id,name,mimeType)";

  const url = "https://www.googleapis.com/drive/v3/files"
    + `?q=${encodeURIComponent(query)}`
    + `&fields=${encodeURIComponent(fields)}`
    + `&orderBy=name`
    + `&pageSize=30`
    + `&key=${API_KEY}`;

  const res  = await fetch(url);
  const data = await res.json();

  if (data.error) throw new Error(data.error.message);
  if (!data.files || data.files.length === 0)
    throw new Error("No se encontraron archivos multimedia en la carpeta.");

  return data.files;
}

// ══════════════════════════════════════════════════════════════
//   2. CONSTRUIR LOS SLIDES EN EL DOM
// ══════════════════════════════════════════════════════════════

/**
 * Genera el HTML de cada slide y los inyecta en el track del carrusel.
 * Cada slide usa carga diferida (lazy loading) para optimizar rendimiento.
 * @param {Array} lista - Array de archivos obtenidos de Drive API
 */
function construirSlides(lista) {
  total = lista.length;

  lista.forEach((archivo, i) => {
    const esVideo = MIME_VIDEOS.includes(archivo.mimeType);
    const desc    = DESCRIPCIONES[archivo.name] || "";

    /**
     * URL directa con autenticación por API Key.
     * Sirve para videos y como fallback de imágenes.
     */
    const mediaUrl = `https://www.googleapis.com/drive/v3/files/${archivo.id}`
      + `?alt=media&key=${API_KEY}`;

    /**
     * URL CDN de Google Fotos para imágenes (más rápido, sin cuota de API).
     * Solo funciona si la carpeta es pública.
     */
    const imgUrl = `https://lh3.googleusercontent.com/d/${archivo.id}`;

    const slide = document.createElement("div");
    slide.className       = "slide";
    slide.dataset.idx     = i;
    slide.dataset.tipo    = esVideo ? "video" : "imagen";
    slide.dataset.loaded  = "false";

    if (esVideo) {
      slide.innerHTML = `
        <div class="slide-placeholder" id="ph-${i}">
          <div class="mini-spinner"></div>
          <span>Cargando video...</span>
        </div>
        <video
          data-src="${mediaUrl}"
          preload="none"
          playsinline
          muted
          style="display:none; object-fit: contain !important;"
        ></video>
        <div class="slide-overlay" style="${desc ? "" : "min-height:0;padding:1rem 2rem;"}">
          <span class="type-badge">▶ Video</span>
          ${desc ? `<p class="slide-desc">${desc}</p>` : ""}
        </div>`;
    } else {
      slide.innerHTML = `
        <div class="slide-placeholder" id="ph-${i}">
          <div class="mini-spinner"></div>
        </div>
        <img
          data-src="${imgUrl}"
          data-fallback="${mediaUrl}"
          alt="${archivo.name}"
          style="object-fit: contain !important;"
        >
        ${desc ? `<div class="slide-overlay"><p class="slide-desc">${desc}</p></div>` : ""}`;
    }

    track.appendChild(slide);

    // Crear punto de navegación
    const dot = document.createElement("button");
    dot.className = "dot" + (i === 0 ? " active" : "");
    dot.setAttribute("aria-label", `Ir al slide ${i + 1}`);
    dot.setAttribute("role", "tab");
    dot.onclick = () => {
      clearInterval(timerInterval);
      goTo(i);
      empezarTimer();
    };
    dotsEl.appendChild(dot);
  });

  // Revelar controles del carrusel
  document.getElementById("loading").style.display      = "none";
  track.style.display                                    = "flex";
  document.getElementById("btn-left").style.display     = "flex";
  document.getElementById("btn-right").style.display    = "flex";
  document.getElementById("progress-bar").style.display = "block";

  // Precargar el primero y el segundo slide
  cargarSlide(0);
  if (total > 1) cargarSlide(1);

  empezarTimer();
}

// ══════════════════════════════════════════════════════════════
//   3. CARGA BAJO DEMANDA (LAZY LOADING POR SLIDE)
// ══════════════════════════════════════════════════════════════

/**
 * Carga el contenido multimedia de un slide específico.
 * Para imágenes: intenta primero el CDN (más rápido), luego la API Key.
 * Para videos: asigna el src solo cuando el slide va a mostrarse.
 * @param {number} idx - Índice del slide a cargar
 */
function cargarSlide(idx) {
  const slides = track.querySelectorAll(".slide");
  const slide  = slides[idx];
  if (!slide || slide.dataset.loaded === "true") return;
  slide.dataset.loaded = "true";

  const ph = slide.querySelector(".slide-placeholder");

  if (slide.dataset.tipo === "imagen") {
    const img      = slide.querySelector("img");
    const src      = img.dataset.src;
    const fallback = img.dataset.fallback;

    // Intentar carga por CDN
    const tmp = new Image();
    tmp.onload = () => {
      img.src = src;
      img.classList.add("loaded");
      if (ph) ph.style.display = "none";
    };
    tmp.onerror = () => {
      // CDN falló → usar URL con API Key
      const tmp2 = new Image();
      tmp2.onload = () => {
        img.src = fallback;
        img.classList.add("loaded");
        if (ph) ph.style.display = "none";
      };
      tmp2.onerror = () => {
        if (ph) ph.innerHTML = '<span style="opacity:0.4;font-size:13px;">Sin imagen</span>';
      };
      tmp2.src = fallback;
    };
    tmp.src = src;

  } else {
    // Video: asignar src y mostrar cuando esté listo
    const video = slide.querySelector("video");
    video.src = video.dataset.src;
    video.style.display = "block";
    if (ph) ph.style.display = "none";

    video.addEventListener("canplay", () => {
      if (ph) ph.style.display = "none";
    }, { once: true });
  }
}

// ══════════════════════════════════════════════════════════════
//   4. GESTIÓN DE VIDEO (REPRODUCCIÓN AUTOMÁTICA)
// ══════════════════════════════════════════════════════════════

/**
 * Pausa todos los videos y reproduce el del slide actual.
 * El autoplay del carrusel se pausa mientras un video está activo.
 * Al terminar el video, avanza al siguiente slide automáticamente.
 * @param {number} idx - Índice del slide actual
 */
function gestionarVideo(idx) {
  // Pausar y reiniciar todos los videos; limpiar cualquier handler previo
  track.querySelectorAll("video").forEach(v => {
    v.pause();
    v.currentTime = 0;
    v.onended = null;
  });

  const slides = track.querySelectorAll(".slide");
  const slide  = slides[idx];
  if (!slide || slide.dataset.tipo !== "video") {
    pausadoPorVideo = false;
    return;
  }

  const video = slide.querySelector("video");

  // Si aún no tiene src cargado, cargarlo ahora
  if (!video.src || video.src === window.location.href) {
    video.src = video.dataset.src;
    video.style.display = "block";
    const ph = slide.querySelector(".slide-placeholder");
    if (ph) ph.style.display = "none";
  }

  // Pausar autoplay del carrusel mientras dura el video
  pausadoPorVideo = true;
  clearInterval(timerInterval);
  cancelAnimationFrame(animFrame);
  progEl.style.width = "0%";

  // Asignar onended ANTES de play() para no perder el evento
  video.onended = () => {
    video.onended = null;
    pausadoPorVideo = false;
    goTo(current + 1);
    empezarTimer();
  };

  video.play().catch(() => {
    // Autoplay bloqueado por el navegador → continuar con timer normal
    video.onended = null;
    pausadoPorVideo = false;
    empezarTimer();
  });
}

// ══════════════════════════════════════════════════════════════
//   5. NAVEGACIÓN DEL CARRUSEL
// ══════════════════════════════════════════════════════════════

/**
 * Navega al slide indicado, actualiza la posición visual,
 * los puntos de navegación y precarga los slides adyacentes.
 * @param {number} n - Índice destino (se normaliza con módulo)
 */
function goTo(n) {
  current = (n + total) % total;
  track.style.transform = `translateX(-${current * 100}%)`;

  // Actualizar puntos activos
  document.querySelectorAll(".dot").forEach((dot, i) =>
    dot.classList.toggle("active", i === current));

  reiniciarProgreso();

  // Precargar slide actual y el siguiente
  cargarSlide(current);
  cargarSlide((current + 1) % total);

  gestionarVideo(current);
}

/**
 * Mueve el carrusel una posición (llamado desde los botones de flecha).
 * @param {number} dir - Dirección: 1 (siguiente) o -1 (anterior)
 */
function mover(dir) {
  // Si hay un video activo, limpiar su handler antes de navegar
  track.querySelectorAll("video").forEach(v => {
    v.pause();
    v.currentTime = 0;
    v.onended = null;
  });
  pausadoPorVideo = false;
  clearInterval(timerInterval);
  cancelAnimationFrame(animFrame);
  goTo(current + dir);
  empezarTimer();
}

// Exponer mover() globalmente para los onclick del HTML
window.mover = mover;

// ══════════════════════════════════════════════════════════════
//   6. BARRA DE PROGRESO ANIMADA
// ══════════════════════════════════════════════════════════════

function reiniciarProgreso() {
  cancelAnimationFrame(animFrame);
  progEl.style.width = "0%";
  if (!pausadoPorVideo) animarProgreso();
}

function animarProgreso() {
  t0 = performance.now();
  function tick(now) {
    const pct = Math.min(((now - t0) / INTERVALO) * 100, 100);
    progEl.style.width = pct + "%";
    if (pct < 100) animFrame = requestAnimationFrame(tick);
  }
  animFrame = requestAnimationFrame(tick);
}

function empezarTimer() {
  clearInterval(timerInterval);
  if (pausadoPorVideo) return;
  reiniciarProgreso();
  timerInterval = setInterval(() => goTo(current + 1), INTERVALO);
}

// ══════════════════════════════════════════════════════════════
//   7. EVENTOS DEL CARRUSEL (HOVER, TÁCTIL, TECLADO)
// ══════════════════════════════════════════════════════════════

const carouselWrapper = document.getElementById("carousel");

// Pausa al pasar el ratón (solo en imágenes, no interrumpe videos)
carouselWrapper.addEventListener("mouseenter", () => {
  if (!pausadoPorVideo) {
    clearInterval(timerInterval);
    cancelAnimationFrame(animFrame);
  }
});

carouselWrapper.addEventListener("mouseleave", () => {
  if (!pausadoPorVideo) empezarTimer();
});

// Soporte táctil — swipe horizontal
let touchX = 0;
carouselWrapper.addEventListener("touchstart", e => {
  touchX = e.touches[0].clientX;
}, { passive: true });

carouselWrapper.addEventListener("touchend", e => {
  const diff = touchX - e.changedTouches[0].clientX;
  if (Math.abs(diff) > 50) mover(diff > 0 ? 1 : -1);
}, { passive: true });

// Soporte teclado — flechas izquierda/derecha
document.addEventListener("keydown", e => {
  if (e.key === "ArrowLeft")  mover(-1);
  if (e.key === "ArrowRight") mover(1);
});

// ══════════════════════════════════════════════════════════════
//   8. NAVEGACIÓN — MENÚS DROPDOWN
// ══════════════════════════════════════════════════════════════

const navItems = document.querySelectorAll(".nav-item.has-dropdown");

navItems.forEach(item => {
  const btn      = item.querySelector(".nav-btn");
  const dropdown = item.querySelector(".dropdown");

  // Abrir/cerrar con clic
  btn.addEventListener("click", e => {
    e.stopPropagation();
    const isOpen = item.classList.contains("open");

    // Cerrar todos los demás
    navItems.forEach(other => {
      other.classList.remove("open");
      other.querySelector(".nav-btn").setAttribute("aria-expanded", "false");
    });

    if (!isOpen) {
      item.classList.add("open");
      btn.setAttribute("aria-expanded", "true");
    }
  });
});

// Cerrar dropdowns al hacer clic fuera
document.addEventListener("click", () => {
  navItems.forEach(item => {
    item.classList.remove("open");
    item.querySelector(".nav-btn").setAttribute("aria-expanded", "false");
  });
});

// ── Smooth scroll para los links del dropdown ──
document.querySelectorAll('.dropdown-link[href^="#"]').forEach(link => {
  link.addEventListener("click", e => {
    e.preventDefault();
    const targetId = link.getAttribute("href").slice(1);
    const target   = document.getElementById(targetId);

    // Cerrar nav móvil si está abierta
    mainNav.classList.remove("open");
    hamburger.classList.remove("open");
    hamburger.setAttribute("aria-expanded", "false");

    if (target) {
      const offset = target.getBoundingClientRect().top + window.scrollY
        - parseInt(getComputedStyle(document.documentElement).getPropertyValue("--header-h"));
      window.scrollTo({ top: offset, behavior: "smooth" });
    }

    // Cerrar dropdowns
    navItems.forEach(item => item.classList.remove("open"));
  });
});

// ══════════════════════════════════════════════════════════════
//   9. HAMBURGER MENU (MÓVIL)
// ══════════════════════════════════════════════════════════════

const hamburger = document.getElementById("hamburger");
const mainNav   = document.getElementById("main-nav");

hamburger.addEventListener("click", e => {
  e.stopPropagation();
  const isOpen = mainNav.classList.contains("open");
  mainNav.classList.toggle("open");
  hamburger.classList.toggle("open");
  hamburger.setAttribute("aria-expanded", String(!isOpen));
});

// Cerrar nav móvil al hacer clic fuera
document.addEventListener("click", e => {
  if (!mainNav.contains(e.target) && !hamburger.contains(e.target)) {
    mainNav.classList.remove("open");
    hamburger.classList.remove("open");
    hamburger.setAttribute("aria-expanded", "false");
  }
});

// ══════════════════════════════════════════════════════════════
//   10. HEADER STICKY — cambio de estilo al hacer scroll
// ══════════════════════════════════════════════════════════════

const siteHeader = document.getElementById("site-header");

window.addEventListener("scroll", () => {
  siteHeader.classList.toggle("scrolled", window.scrollY > 80);
}, { passive: true });

// ══════════════════════════════════════════════════════════════
//   11. SCROLL REVEAL — animación de elementos al aparecer
// ══════════════════════════════════════════════════════════════

const revealObserver = new IntersectionObserver(
  entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        // Pequeño delay escalonado entre columnas
        const delay = entry.target.classList.contains("reveal-right") ? 150 : 0;
        setTimeout(() => entry.target.classList.add("visible"), delay);
      } else {
        entry.target.classList.remove("visible");
      }
    });
  },
  { threshold: 0.15, rootMargin: "0px 0px -60px 0px" }
);

document.querySelectorAll(".reveal-left, .reveal-right").forEach(el =>
  revealObserver.observe(el));

// ══════════════════════════════════════════════════════════════
//   12. AÑO DINÁMICO EN EL FOOTER
// ══════════════════════════════════════════════════════════════

const yearEl = document.getElementById("year");
if (yearEl) yearEl.textContent = new Date().getFullYear();

// ══════════════════════════════════════════════════════════════
//   13. INICIAR — Cargar archivos desde Google Drive
// ══════════════════════════════════════════════════════════════

cargarLista()
  .then(construirSlides)
  .catch(err => {
    // Mostrar error elegante en la pantalla de carga
    const loadingScreen = document.getElementById("loading");
    if (loadingScreen) {
      loadingScreen.innerHTML = `
        <div style="text-align:center;padding:2rem;max-width:400px;">
          <div style="font-family:'Cinzel',serif;font-size:2rem;color:#D4AF37;letter-spacing:0.15em;margin-bottom:1rem;">
            MARRERO
          </div>
          <p style="color:#ff6b6b;font-size:0.9rem;margin-bottom:0.75rem;">
            ⚠ ${err.message}
          </p>
          <p style="color:rgba(245,240,232,0.35);font-size:0.75rem;line-height:1.6;">
            Verifica la API Key, el Folder ID y que la carpeta<br>
            esté compartida como pública en Google Drive.
          </p>
        </div>
      `;
    }
    console.error("[Marrero Productions] Error al cargar Drive:", err);
  });

// ══════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════
//
//   A PARTIR DE AQUÍ: NUEVAS FUNCIONALIDADES
//   (todo lo de arriba se mantiene intacto)
//
// ══════════════════════════════════════════════════════════════
// ══════════════════════════════════════════════════════════════

// ══ NUEVA FUNCIONALIDAD: CONFIGURACIÓN ADICIONAL ══

/**
 * Número de WhatsApp de contacto (formato internacional, sin "+" ni espacios).
 * Edita este valor con el número real de Marrero Productions.
 */
const WHATSAPP = "34600000000";

// ══════════════════════════════════════════════════════════════
//   14. SISTEMA DE MODALES
// ══════════════════════════════════════════════════════════════

/**
 * Referencia al modal actualmente abierto (o null si no hay ninguno).
 * Se usa para poder cerrarlo con la tecla Escape.
 */
let modalActivo = null;

/**
 * Abre un modal por su id, añade la animación de entrada y
 * bloquea el scroll del body mientras está abierto.
 * @param {string} modalId - id del elemento .modal-overlay a abrir
 */
function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;

  modal.hidden = false;
  // Forzar reflow para que la transición de entrada se aplique
  // (si añadimos la clase en el mismo frame que quitamos [hidden], el navegador la ignora)
  void modal.offsetWidth;
  modal.classList.add("is-open");

  document.body.style.overflow = "hidden";
  modalActivo = modal;

  // Foco accesible: mover el foco al botón de cierre
  const closeBtn = modal.querySelector("[data-modal-close]");
  if (closeBtn) closeBtn.focus();
}

/**
 * Cierra un modal por su id con animación de salida (fadeOut)
 * y restaura el scroll del body.
 * @param {string} modalId - id del elemento .modal-overlay a cerrar
 */
function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;

  modal.classList.remove("is-open");
  document.body.style.overflow = "";
  if (modalActivo === modal) modalActivo = null;

  // Esperar a que termine la transición CSS antes de ocultar con [hidden]
  const onTransitionEnd = () => {
    modal.hidden = true;
    modal.removeEventListener("transitionend", onTransitionEnd);
  };
  modal.addEventListener("transitionend", onTransitionEnd);

  // Fallback por si transitionend no dispara (ej. display ya en none)
  setTimeout(() => { modal.hidden = true; }, 400);
}

// Exponer ambas funciones globalmente (útil para onclick inline si se necesitan)
window.openModal  = openModal;
window.closeModal = closeModal;

// Botones que abren modales: data-modal-target="modal-x" (usados en index.html)
// y compatibilidad con data-modal="modal-x" por si se usa esa variante.
document.querySelectorAll("[data-modal-target], [data-modal]").forEach(trigger => {
  trigger.addEventListener("click", () => {
    const targetId = trigger.dataset.modalTarget || trigger.dataset.modal;
    if (!targetId) return;

    openModal(targetId);

    // Si el trigger trae un asunto predefinido (ej. tarjetas de servicios
    // o las opciones de "Aparece en Marrero"), pre-rellenamos el campo
    // Asunto del modal de contacto genérico.
    const subject = trigger.dataset.subject;
    if (subject && targetId === "modal-contacto") {
      const subjectField = document.querySelector("#modal-contacto [data-subject-field]");
      if (subjectField) subjectField.value = subject;
    }
  });
});

// Botones de cierre explícito dentro de cualquier modal
document.querySelectorAll("[data-modal-close]").forEach(btn => {
  btn.addEventListener("click", () => {
    const modal = btn.closest(".modal-overlay");
    if (modal) closeModal(modal.id);
  });
});

// Clic fuera del .modal-content cierra el modal (clic directo sobre el overlay)
document.querySelectorAll(".modal-overlay").forEach(overlay => {
  overlay.addEventListener("click", e => {
    if (e.target === overlay) closeModal(overlay.id);
  });
});

// Tecla Escape cierra el modal activo
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && modalActivo) closeModal(modalActivo.id);
});

// ══════════════════════════════════════════════════════════════
//   15. PESTAÑAS / FILTROS DEL PORTAFOLIO
// ══════════════════════════════════════════════════════════════

const filterButtons = document.querySelectorAll(".filter-btn");
const portfolioGrid  = document.getElementById("portfolio-drive-grid");

filterButtons.forEach(btn => {
  btn.addEventListener("click", () => {
    const categoria = btn.dataset.filter;

    // Marcar el tab activo
    filterButtons.forEach(b => {
      b.classList.remove("is-active");
      b.setAttribute("aria-selected", "false");
    });
    btn.classList.add("is-active");
    btn.setAttribute("aria-selected", "true");

    if (!portfolioGrid) return;

    // Si la categoría aún no se ha cargado desde Drive, la cargamos ahora
    if (categoria !== "todos" && !portfolioGrid.dataset[`loaded_${categoria}`]) {
      const folderId = PORTAFOLIO_SUBCARPETAS[categoria];
      if (folderId) cargarPortafolioCategory(folderId, categoria);
    }

    // Filtrar (con fade) los elementos ya presentes en el grid
    const items = portfolioGrid.querySelectorAll(".portfolio-item");
    items.forEach(item => {
      const coincide = categoria === "todos" || item.dataset.category === categoria;
      item.style.transition = "opacity 0.3s ease";
      item.style.opacity = coincide ? "1" : "0";
      setTimeout(() => {
        item.style.display = coincide ? "" : "none";
      }, coincide ? 0 : 300);
      if (coincide) item.style.display = "";
    });
  });
});

// ══════════════════════════════════════════════════════════════
//   16. PORTAFOLIO — CARGA DESDE SUBCARPETAS DE GOOGLE DRIVE
// ══════════════════════════════════════════════════════════════

/**
 * Mapa categoría → ID de subcarpeta de Drive.
 * Sustituye estos IDs por los reales de cada subcarpeta dentro de
 * la carpeta de portafolio en Google Drive.
 */
const PORTAFOLIO_SUBCARPETAS = {
  videoclips:   "ID_SUBCARPETA_VIDEOCLIPS",
  entrevistas:  "ID_SUBCARPETA_ENTREVISTAS",
  eventos:      "ID_SUBCARPETA_EVENTOS",
  fotografia:   "ID_SUBCARPETA_FOTOGRAFIA",
  podcast:      "ID_SUBCARPETA_PODCAST",
};

/**
 * Carga los archivos de una subcarpeta de Drive y los añade al grid
 * del portafolio, marcados con su categoría para el sistema de filtros.
 * Muestra un skeleton-loading mientras la petición está en curso.
 * @param {string} folderId - ID de la subcarpeta en Drive
 * @param {string} category - Nombre de la categoría (videoclips, eventos, etc.)
 */
async function cargarPortafolioCategory(folderId, category) {
  if (!portfolioGrid || !folderId || folderId.startsWith("ID_SUBCARPETA")) return;

  portfolioGrid.dataset[`loaded_${category}`] = "loading";

  // Skeletons de carga mientras llega la respuesta
  const skeletons = [];
  for (let i = 0; i < 3; i++) {
    const sk = document.createElement("div");
    sk.className = "img-placeholder portfolio-item skeleton-loading";
    sk.dataset.category = category;
    sk.innerHTML = `<span class="placeholder-label">CARGANDO…</span>`;
    portfolioGrid.appendChild(sk);
    skeletons.push(sk);
  }

  try {
    const mimes = [...MIME_IMAGENES, ...MIME_VIDEOS]
      .map(m => `mimeType='${m}'`)
      .join(" or ");
    const query  = `'${folderId}' in parents and (${mimes}) and trashed=false`;
    const fields = "files(id,name,mimeType)";

    const url = "https://www.googleapis.com/drive/v3/files"
      + `?q=${encodeURIComponent(query)}`
      + `&fields=${encodeURIComponent(fields)}`
      + `&orderBy=name`
      + `&pageSize=20`
      + `&key=${API_KEY}`;

    const res  = await fetch(url);
    const data = await res.json();

    // Quitar skeletons antes de insertar los resultados reales
    skeletons.forEach(sk => sk.remove());

    if (data.error || !data.files || data.files.length === 0) {
      portfolioGrid.dataset[`loaded_${category}`] = "empty";
      return;
    }

    data.files.forEach(archivo => {
      const esVideo = MIME_VIDEOS.includes(archivo.mimeType);
      const imgUrl  = `https://lh3.googleusercontent.com/d/${archivo.id}`;

      const item = document.createElement("div");
      item.className = "portfolio-item";
      item.dataset.category = category;

      item.innerHTML = esVideo
        ? `<video src="https://www.googleapis.com/drive/v3/files/${archivo.id}?alt=media&key=${API_KEY}" muted preload="metadata"></video>
           <div class="portfolio-item-overlay">
             <span class="portfolio-play">▶</span>
             <span>${archivo.name}</span>
           </div>`
        : `<img src="${imgUrl}" alt="${archivo.name}" loading="lazy">
           <div class="portfolio-item-overlay">
             <span>${archivo.name}</span>
           </div>`;

      portfolioGrid.appendChild(item);
    });

    portfolioGrid.dataset[`loaded_${category}`] = "true";
  } catch (err) {
    skeletons.forEach(sk => sk.remove());
    console.error(`[Marrero Productions] Error al cargar portafolio (${category}):`, err);
  }
}

// ══════════════════════════════════════════════════════════════
//   17. CARRUSEL DE TESTIMONIOS
// ══════════════════════════════════════════════════════════════

(function initTestimonialCarousel() {
  const track   = document.getElementById("testimonial-track");
  const dotsBox = document.getElementById("testimonial-dots");
  if (!track || !dotsBox) return;

  const slides = Array.from(track.querySelectorAll(".testimonial-slide"));
  if (slides.length === 0) return;

  let idx = slides.findIndex(s => s.classList.contains("is-active"));
  if (idx < 0) idx = 0;

  let timer = null;
  const INTERVALO_TESTIMONIOS = 5000;

  // Construir los dots
  slides.forEach((_, i) => {
    const dot = document.createElement("button");
    dot.className = "dot" + (i === idx ? " active" : "");
    dot.setAttribute("aria-label", `Ver testimonio ${i + 1}`);
    dot.addEventListener("click", () => {
      irATestimonio(i);
      reiniciarTimerTestimonios();
    });
    dotsBox.appendChild(dot);
  });

  function irATestimonio(n) {
    slides[idx].classList.remove("is-active");
    dotsBox.children[idx].classList.remove("active");

    idx = (n + slides.length) % slides.length;

    slides[idx].classList.add("is-active");
    dotsBox.children[idx].classList.add("active");
  }

  function reiniciarTimerTestimonios() {
    clearInterval(timer);
    timer = setInterval(() => irATestimonio(idx + 1), INTERVALO_TESTIMONIOS);
  }

  reiniciarTimerTestimonios();

  // Pausar al pasar el ratón
  const carrusel = track.closest(".testimonial-carousel");
  if (carrusel) {
    carrusel.addEventListener("mouseenter", () => clearInterval(timer));
    carrusel.addEventListener("mouseleave", reiniciarTimerTestimonios);
  }
})();

// ══════════════════════════════════════════════════════════════
//   18. FORMULARIO DE CONTACTO — VALIDACIÓN Y ENVÍO
// ══════════════════════════════════════════════════════════════

/**
 * Valida un email con una expresión regular simple pero robusta
 * para casos de uso reales (no pretende cubrir el RFC completo).
 * @param {string} value
 * @returns {boolean}
 */
function esEmailValido(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/**
 * Construye y abre una URL de WhatsApp con el mensaje pre-formateado
 * a partir de los datos del formulario.
 * @param {string} nombre
 * @param {string} asunto
 * @param {string} mensaje
 */
function enviarWhatsApp(nombre, asunto, mensaje) {
  const texto = `Hola Marrero Productions, soy ${nombre}.%0A`
    + `Asunto: ${asunto || "Información general"}%0A`
    + `Mensaje: ${mensaje}`;
  const url = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto).replace(/%2520/g, "%20")}`;
  window.open(url, "_blank", "noopener");
}
window.enviarWhatsApp = enviarWhatsApp;

/**
 * Activa validación en tiempo real y envío sin recarga para
 * cualquier formulario de contacto presente en la página
 * (el principal de #contacto y el rápido de los modales).
 * @param {HTMLFormElement} form
 */
function inicializarFormularioContacto(form) {
  if (!form) return;

  const campos = form.querySelectorAll("input[required], select[required], textarea[required]");
  const emailField = form.querySelector('input[type="email"]');

  // Validación visual en tiempo real (al salir del campo y al escribir)
  campos.forEach(campo => {
    const validarCampo = () => {
      const vacio = !campo.value.trim();
      campo.classList.toggle("field-invalid", vacio);
    };
    campo.addEventListener("blur", validarCampo);
    campo.addEventListener("input", () => campo.classList.remove("field-invalid"));
  });

  if (emailField) {
    emailField.addEventListener("blur", () => {
      const valido = emailField.value.trim() === "" || esEmailValido(emailField.value.trim());
      emailField.classList.toggle("field-invalid", !valido);
    });
  }

  form.addEventListener("submit", e => {
    e.preventDefault();

    // Revalidar todo antes de enviar
    let formularioValido = true;
    campos.forEach(campo => {
      if (!campo.value.trim()) {
        campo.classList.add("field-invalid");
        formularioValido = false;
      }
    });
    if (emailField && emailField.value.trim() && !esEmailValido(emailField.value.trim())) {
      emailField.classList.add("field-invalid");
      formularioValido = false;
    }
    if (!formularioValido) return;

    const submitBtn = form.querySelector('button[type="submit"]');
    const textoOriginal = submitBtn ? submitBtn.innerHTML : "";

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span class="btn-spinner"></span> Enviando…`;
    }

    // Simulación de envío (sustituir por fetch a tu backend/Formspree/etc.)
    setTimeout(() => {
      const nombre  = form.querySelector('[name="nombre"]')?.value || "Cliente";
      const asunto  = form.querySelector('[name="asunto"]')?.value || "";
      const mensaje = form.querySelector('[name="mensaje"]')?.value || "";

      if (submitBtn) {
        submitBtn.innerHTML = "✓ ¡Mensaje enviado!";
        submitBtn.classList.add("submit-success");
      }

      // Ofrecer también el envío directo por WhatsApp con los mismos datos
      enviarWhatsApp(nombre, asunto, mensaje);

      setTimeout(() => {
        form.reset();
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = textoOriginal;
          submitBtn.classList.remove("submit-success");
        }
        // Si el formulario vive dentro de un modal, lo cerramos
        const modalPadre = form.closest(".modal-overlay");
        if (modalPadre) closeModal(modalPadre.id);
      }, 1800);
    }, 1200);
  });
}

inicializarFormularioContacto(document.getElementById("contact-form"));
inicializarFormularioContacto(document.getElementById("modal-contact-form"));

// ══════════════════════════════════════════════════════════════
//   19. CONTADOR ANIMADO DE ESTADÍSTICAS
// ══════════════════════════════════════════════════════════════

/**
 * Anima un número desde 0 hasta valorFinal en duracionMs,
 * usando requestAnimationFrame para una animación fluida.
 * @param {HTMLElement} elemento - elemento que contendrá el número
 * @param {number} valorFinal - valor final del contador
 * @param {number} duracionMs - duración total de la animación
 */
function animarContador(elemento, valorFinal, duracionMs = 1500) {
  const inicio = performance.now();
  const prefijo = elemento.dataset.prefix || "+";

  function tick(ahora) {
    const progreso = Math.min((ahora - inicio) / duracionMs, 1);
    // easeOutQuad para una desaceleración natural al final
    const progresoSuave = 1 - (1 - progreso) * (1 - progreso);
    const valorActual = Math.round(progresoSuave * valorFinal);

    elemento.textContent = `${prefijo}${valorActual}`;

    if (progreso < 1) requestAnimationFrame(tick);
    else elemento.textContent = `${prefijo}${valorFinal}`;
  }

  requestAnimationFrame(tick);
}

// Activar los contadores de .stat-number cuando la fila de stats entra en pantalla
const statsRow = document.querySelector(".stats-row");
if (statsRow) {
  const statsObserver = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;

        entry.target.querySelectorAll(".stat-number").forEach(el => {
          // Extrae el número del texto actual (ej. "+8" → 8) como valor final
          const valorFinal = parseInt(el.textContent.replace(/[^\d]/g, ""), 10) || 0;
          el.dataset.prefix = el.textContent.trim().startsWith("+") ? "+" : "";
          animarContador(el, valorFinal, 1600);
        });

        statsObserver.unobserve(entry.target);
      });
    },
    { threshold: 0.4 }
  );
  statsObserver.observe(statsRow);
}

// ══════════════════════════════════════════════════════════════
//   20. SMOOTH SCROLL MEJORADO (resto de anclas de la página)
// ══════════════════════════════════════════════════════════════

// El smooth scroll de .dropdown-link ya está implementado más arriba (sección 8).
// Aquí cubrimos el resto de enlaces internos: nav-link, footer-links, CTAs, etc.
document.querySelectorAll('a[href^="#"]:not(.dropdown-link)').forEach(link => {
  link.addEventListener("click", e => {
    const targetId = link.getAttribute("href").slice(1);
    if (!targetId) return; // ignora href="#" vacío

    const target = document.getElementById(targetId);
    if (!target) return;

    e.preventDefault();

    const headerH = parseInt(
      getComputedStyle(document.documentElement).getPropertyValue("--header-h")
    ) || 72;

    const offset = target.getBoundingClientRect().top + window.scrollY - headerH;
    window.scrollTo({ top: offset, behavior: "smooth" });

    // Actualiza la URL sin recargar ni saltar el scroll
    history.pushState(null, "", `#${targetId}`);

    // Cerrar nav móvil si estaba abierta
    if (mainNav.classList.contains("open")) {
      mainNav.classList.remove("open");
      hamburger.classList.remove("open");
      hamburger.setAttribute("aria-expanded", "false");
    }
  });
});

// ══════════════════════════════════════════════════════════════
//   21. LAZY LOADING GENÉRICO — IMÁGENES CON data-src
// ══════════════════════════════════════════════════════════════

// Nota: el carrusel hero y el portafolio ya gestionan su propia carga
// diferida; este observer cubre cualquier otra <img data-src="..."> que
// se añada en el resto de la página (ej. fotos de artistas o testimonios).
const lazyImages = document.querySelectorAll("img[data-src]:not(.slide img)");

if (lazyImages.length > 0) {
  const lazyObserver = new IntersectionObserver(
    (entries, observer) => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;

        const img = entry.target;
        img.src = img.dataset.src;
        img.addEventListener("load", () => img.classList.add("loaded"), { once: true });
        observer.unobserve(img);
      });
    },
    { rootMargin: "200px 0px" }
  );

  lazyImages.forEach(img => lazyObserver.observe(img));
}

// ══════════════════════════════════════════════════════════════
//   22. BOTÓN FLOTANTE DE WHATSAPP — visibilidad inteligente
// ══════════════════════════════════════════════════════════════

(function initWhatsappFloat() {
  const whatsappBtn = document.querySelector(".whatsapp-float");
  if (!whatsappBtn) return;

  // Asegura que el href apunta al número configurado en WHATSAPP
  whatsappBtn.href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(
    "Hola Marrero Productions, me gustaría obtener más información."
  )}`;

  // Oculto mientras estamos en el hero; visible al pasar la primera sección
  whatsappBtn.style.opacity = "0";
  whatsappBtn.style.visibility = "hidden";
  whatsappBtn.style.transition = "opacity 0.3s ease, visibility 0.3s ease";

  const heroSection = document.getElementById("hero");
  if (!heroSection) {
    // Si no hay hero (caso defensivo), mostrarlo directamente
    whatsappBtn.style.opacity = "1";
    whatsappBtn.style.visibility = "visible";
    return;
  }

  const heroObserver = new IntersectionObserver(
    entries => {
      entries.forEach(entry => {
        const visible = !entry.isIntersecting; // visible cuando el hero NO está en pantalla
        whatsappBtn.style.opacity = visible ? "1" : "0";
        whatsappBtn.style.visibility = visible ? "visible" : "hidden";
      });
    },
    { threshold: 0 }
  );

  heroObserver.observe(heroSection);
})();

