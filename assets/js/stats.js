/* Live numbers from assets/data/stats.json (refreshed daily by a GitHub Action).
   [data-stars="repo"]: the first number in the text becomes that repo's stars.
   Links to PRs/MRs inside an <li> with a .st label get their [open]/[merged] state. */
(function () {
  var url = new URL("../data/stats.json", document.currentScript.src);
  fetch(url, { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (s) {
    if (!s) return;
    document.querySelectorAll("[data-stars]").forEach(function (el) {
      var n = s.stars && s.stars[el.dataset.stars];
      if (typeof n !== "number") return;
      var w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), t;
      while ((t = w.nextNode())) if (/\d+/.test(t.nodeValue)) { t.nodeValue = t.nodeValue.replace(/\d+/, n); break; }
    });
    document.querySelectorAll("li > .st").forEach(function (st) {
      var a = st.parentNode.querySelector("a[href]"), state = a && s.prs && s.prs[a.href];
      if (!state) return;
      if (state === "opened") state = "open";
      if (state === "closed") { st.parentNode.hidden = true; return; }
      st.textContent = "[" + state + "]";
      st.parentNode.classList.toggle("merged", state === "merged");
    });
  }).catch(function () {});
})();
