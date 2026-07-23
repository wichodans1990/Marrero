/* ══════════════════════════════════════════════════════════════
   MARRERO PRODUCTIONS — DRIVE-GALLERY.JS
   Módulo reutilizable para cargar imágenes y videos desde una
   carpeta de Google Drive (API v3) y pintarlos como tarjetas
   .portfolio-item dentro de cualquier grid del sitio.

   Se usa desde:
   - pages/portafolio.html (galería completa, por categorías)
   - opcionalmente desde index.html si se decide dejar de usar la
     copia inline que ya vive en script.js

   Expone: window.MarreroDrive.cargarCarpeta({ ... })
══════════════════════════════════════════════════════════════ */

(function () {
  "use strict";

  const MIME_IMAGENES = ["image/jpeg", "image/png", "image/gif", "image/webp"];
  const MIME_VIDEOS   = ["video/mp4", "video/quicktime", "video/x-msvideo", "video/webm"];

  /**
   * Crea el markup de una tarjeta .portfolio-item para un archivo de Drive.
   * @param {{id:string, name:string, mimeType:string}} archivo
   * @param {string} apiKey
   * @param {string} categoria
   * @returns {HTMLElement}
   */
  function crearItemPortafolio(archivo, apiKey, categoria) {
    const esVideo = MIME_VIDEOS.includes(archivo.mimeType);
    const imgUrl  = `https://lh3.googleusercontent.com/d/${archivo.id}`;
    const srcVideo = `https://www.googleapis.com/drive/v3/files/${archivo.id}?alt=media&key=${apiKey}`;

    const item = document.createElement("div");
    item.className = "portfolio-item";
    item.dataset.category = categoria || "todos";
    item.dataset.type = esVideo ? "video" : "image";
    item.dataset.src  = esVideo ? srcVideo : imgUrl;
    item.setAttribute("role", "img");
    item.setAttribute("aria-label", archivo.name);
    item.setAttribute("data-lightbox-item", "");

    item.innerHTML = esVideo
      ? `<video src="${srcVideo}" muted loop autoplay playsinline preload="metadata"></video>
         <div class="portfolio-item-overlay">
           <span class="portfolio-play">&#9654;</span>
           <span>${archivo.name}</span>
         </div>`
      : `<img src="${imgUrl}" alt="${archivo.name}" loading="lazy">
         <div class="portfolio-item-overlay">
           <span>${archivo.name}</span>
         </div>`;

    return item;
  }

  /**
   * Inserta N tarjetas .img-placeholder.skeleton-loading mientras llega la respuesta.
   */
  function crearSkeletons(targetGrid, categoria, cantidad) {
    const skeletons = [];
    for (let i = 0; i < cantidad; i++) {
      const sk = document.createElement("div");
      sk.className = "img-placeholder portfolio-item skeleton-loading";
      sk.dataset.category = categoria || "todos";
      sk.innerHTML = `<span class="placeholder-label">CARGANDO…</span>`;
      targetGrid.appendChild(sk);
      skeletons.push(sk);
    }
    return skeletons;
  }

  /**
   * Carga los archivos de una carpeta de Drive y los añade al grid indicado.
   * @param {Object} opciones
   * @param {string} opciones.folderId   - ID de la carpeta/subcarpeta en Drive
   * @param {string} opciones.apiKey     - API key de Google (misma que index.html)
   * @param {HTMLElement} opciones.targetGrid - contenedor donde insertar las tarjetas
   * @param {string} [opciones.category] - categoría para el sistema de filtros
   * @param {number} [opciones.pageSize] - máximo de archivos a traer (por defecto 20)
   * @returns {Promise<number>} número de archivos insertados
   */
  async function cargarCarpeta({ folderId, apiKey, targetGrid, category, pageSize = 20 }) {
    if (!folderId || !apiKey || !targetGrid) {
      console.warn("[MarreroDrive] Faltan parámetros (folderId, apiKey o targetGrid).");
      return 0;
    }

    const skeletons = crearSkeletons(targetGrid, category, 3);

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
        + `&pageSize=${pageSize}`
        + `&key=${apiKey}`;

      const res  = await fetch(url);
      const data = await res.json();

      skeletons.forEach(sk => sk.remove());

      if (data.error || !data.files || data.files.length === 0) {
        return 0;
      }

      data.files.forEach(archivo => {
        targetGrid.appendChild(crearItemPortafolio(archivo, apiKey, category));
      });

      return data.files.length;
    } catch (err) {
      skeletons.forEach(sk => sk.remove());
      console.error("[MarreroDrive] Error al cargar la carpeta de Drive:", err);
      return 0;
    }
  }

  window.MarreroDrive = { cargarCarpeta, crearItemPortafolio };

})();
