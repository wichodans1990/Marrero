/* ══════════════════════════════════════════════════════════════
   MARRERO PRODUCTIONS — MODALS.JS
   Sistema genérico de apertura/cierre de modales + lightbox de
   fotos/videos, reutilizable en index.html y en las páginas
   secundarias (servicios.html, artistas.html, portafolio.html).

   Si la página ya trae su propio sistema de modales cargado
   (como index.html a través de script.js) este archivo no hace
   nada, para no duplicar listeners.
══════════════════════════════════════════════════════════════ */

(function () {
  "use strict";

  if (typeof window.openModal === "function") {
    // index.html ya inicializó su propio sistema de modales en script.js
    return;
  }

  let modalActivo = null;

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;

    modal.hidden = false;
    void modal.offsetWidth; // forzar reflow para animar la entrada
    modal.classList.add("is-open");

    document.body.style.overflow = "hidden";
    modalActivo = modal;

    const closeBtn = modal.querySelector("[data-modal-close]");
    if (closeBtn) closeBtn.focus();
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;

    modal.classList.remove("is-open");
    document.body.style.overflow = "";
    if (modalActivo === modal) modalActivo = null;

    const onTransitionEnd = () => {
      modal.hidden = true;
      modal.removeEventListener("transitionend", onTransitionEnd);
    };
    modal.addEventListener("transitionend", onTransitionEnd);
    setTimeout(() => { modal.hidden = true; }, 400);
  }

  window.openModal  = openModal;
  window.closeModal = closeModal;

  document.addEventListener("DOMContentLoaded", () => {

    // Disparadores genéricos: data-modal-target="modal-x"
    document.querySelectorAll("[data-modal-target], [data-modal]").forEach(trigger => {
      trigger.addEventListener("click", () => {
        const targetId = trigger.dataset.modalTarget || trigger.dataset.modal;
        if (!targetId) return;
        openModal(targetId);

        const subject = trigger.dataset.subject;
        if (subject) {
          const subjectField = document.querySelector(`#${targetId} [data-subject-field]`);
          if (subjectField) subjectField.value = subject;
        }
      });
    });

    // Botones/click-fuera para cerrar
    document.querySelectorAll("[data-modal-close]").forEach(btn => {
      btn.addEventListener("click", () => {
        const modal = btn.closest(".modal-overlay");
        if (modal) closeModal(modal.id);
      });
    });

    document.querySelectorAll(".modal-overlay").forEach(overlay => {
      overlay.addEventListener("click", e => {
        if (e.target === overlay) closeModal(overlay.id);
      });
    });

    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && modalActivo) closeModal(modalActivo.id);
    });

    // ── Lightbox de fotos/video: cualquier elemento con
    //    data-type="image|video" y data-src="..." abre #modal-lightbox ──
    let itemsLightbox = [];
    let indiceLightbox = -1;

    function renderLightbox(item) {
      const lightboxMedia = document.getElementById("lightbox-media");
      if (!lightboxMedia) return;

      const tipo = item.dataset.type;
      const src  = item.dataset.src;
      const alt  = item.getAttribute("aria-label") || "";

      lightboxMedia.innerHTML = "";

      if (tipo === "video") {
        const video = document.createElement("video");
        video.src = src;
        video.controls = true;
        video.autoplay = true;
        video.playsInline = true;
        lightboxMedia.appendChild(video);
      } else {
        const img = document.createElement("img");
        img.src = src;
        img.alt = alt;
        lightboxMedia.appendChild(img);
      }
    }

    document.addEventListener("click", e => {
      const item = e.target.closest("[data-lightbox-item]");
      if (!item) return;

      itemsLightbox = Array.from(
        item.closest("[data-lightbox-group]")?.querySelectorAll("[data-lightbox-item]")
        || [item]
      );
      indiceLightbox = itemsLightbox.indexOf(item);
      renderLightbox(item);
      openModal("modal-lightbox");
    });

    // Flechas prev/next dentro del lightbox (si existen en el DOM)
    document.querySelector(".lightbox-prev")?.addEventListener("click", () => {
      if (!itemsLightbox.length) return;
      indiceLightbox = (indiceLightbox - 1 + itemsLightbox.length) % itemsLightbox.length;
      renderLightbox(itemsLightbox[indiceLightbox]);
    });

    document.querySelector(".lightbox-next")?.addEventListener("click", () => {
      if (!itemsLightbox.length) return;
      indiceLightbox = (indiceLightbox + 1) % itemsLightbox.length;
      renderLightbox(itemsLightbox[indiceLightbox]);
    });

    // Navegación con flechas del teclado mientras el lightbox está abierto
    document.addEventListener("keydown", e => {
      const modal = document.getElementById("modal-lightbox");
      if (!modal || modal.hidden || !itemsLightbox.length) return;
      if (e.key === "ArrowLeft")  document.querySelector(".lightbox-prev")?.click();
      if (e.key === "ArrowRight") document.querySelector(".lightbox-next")?.click();
    });

    // Al cerrar el lightbox, pausar/vaciar para no seguir reproduciendo audio
    document.getElementById("modal-lightbox")?.addEventListener("transitionend", () => {
      const modal = document.getElementById("modal-lightbox");
      if (modal && modal.hidden) {
        const lightboxMedia = document.getElementById("lightbox-media");
        lightboxMedia?.querySelector("video")?.pause();
        if (lightboxMedia) lightboxMedia.innerHTML = "";
      }
    });

    // Año automático en el footer (por si la página se abre de forma
    // independiente, sin script.js)
    const yearEl = document.getElementById("year");
    if (yearEl && !yearEl.textContent) yearEl.textContent = new Date().getFullYear();
  });

})();
