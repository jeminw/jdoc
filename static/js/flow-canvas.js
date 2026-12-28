/* jdoc 工作流模板交互画布：支持完整图库与同页多个 compact 嵌入，无依赖 */
(function () {
  "use strict";

  var scriptEl = document.querySelector("script[data-flow-canvas]");
  var dataUrl = scriptEl
    ? new URL("../data/flow-templates.json", scriptEl.src).href + "?v=20261228-node-diagrams-1"
    : "/data/flow-templates.json?v=20261228-node-diagrams-1";

  var NODE_W = 196;
  var HEADER_H = 38;
  var PORT_START = 52;
  var PORT_STEP = 24;
  var MIN_K = 0.22;
  var MAX_K = 2.4;

  var COLORS = {
    text: { bg: "#f2f6f3", border: "#b8c9bf", accent: "#5f7a6b", soft: "rgba(95,122,107,.12)" },
    image: { bg: "#f7f1e8", border: "#d8c8b1", accent: "#a17c4d", soft: "rgba(161,124,77,.12)" },
    camera: { bg: "#f1f3f8", border: "#c2c9d8", accent: "#65749a", soft: "rgba(101,116,154,.12)" },
    process: { bg: "#edf4f0", border: "#9fbdae", accent: "#4f7562", soft: "rgba(79,117,98,.13)" },
    preview: { bg: "#eef5f5", border: "#aec8cc", accent: "#4f7f86", soft: "rgba(79,127,134,.12)" },
    default: { bg: "#f5f4ef", border: "#d2cfc4", accent: "#777b70", soft: "rgba(119,123,112,.12)" },
  };

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function createGallery(root, data) {
    var canvas = root.querySelector("[data-flow-canvas]");
    if (!canvas) return;
    var ctx = canvas.getContext("2d");
    var listEl = root.querySelector("[data-flow-list]");
    var searchEl = root.querySelector("[data-flow-search]");
    var groupEl = root.querySelector("[data-flow-group]");
    var inspectorEl = root.querySelector("[data-flow-inspector]");
    var zoomInBtn = root.querySelector("[data-flow-zoom-in]");
    var zoomOutBtn = root.querySelector("[data-flow-zoom-out]");
    var fitBtn = root.querySelector("[data-flow-fit]");
    var compact = root.dataset.compact === "true";
    var requestedTemplate = root.dataset.defaultTemplate || "";

    var state = {
      group: "all",
      query: "",
      templateKey: requestedTemplate || (data.templates.some(function (item) { return item.key === "t2i-view"; }) ? "t2i-view" : data.templates[0].key),
      nodeId: "",
      hoverId: "",
      transform: { x: 40, y: 40, k: 1 },
      drag: null,
    };

    function currentTemplate() {
      return data.templates.find(function (item) {
        return item.key === state.templateKey;
      }) || data.templates[0];
    }

    function nodeDef(type) {
      return data.nodeTypes[type] || {
        label: type,
        icon: "workflow",
        category: "",
        section: "",
        desc: "",
        inputs: [],
        outputs: [],
        params: [],
      };
    }

    function nodeHeight(node) {
      var def = nodeDef(node.type);
      var rows = Math.max(def.inputs.length, def.outputs.length, 1);
      return PORT_START + (rows - 1) * PORT_STEP + 20;
    }

    function colorFor(node) {
      var def = nodeDef(node.type);
      if (def.category === "preview") return COLORS.preview;
      if (def.category === "camera") return COLORS.camera;
      if (def.category === "image") return COLORS.image;
      if (def.category === "text") return COLORS.text;
      if (def.category === "process") return COLORS.process;
      return COLORS.default;
    }

    function portPosition(node, side, index) {
      return {
        x: side === "in" ? node.x : node.x + NODE_W,
        y: node.y + PORT_START + index * PORT_STEP,
      };
    }

    function portIndex(def, side, key) {
      var list = side === "in" ? def.inputs : def.outputs;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].key === key) return i;
      }
      return -1;
    }

    function roundedRect(x, y, w, h, r) {
      var radius = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
    }

    function getContentBounds(template) {
      if (!template || !template.nodes.length) return null;

      var minX = Infinity;
      var minY = Infinity;
      var maxX = -Infinity;
      var maxY = -Infinity;

      template.nodes.forEach(function (node) {
        var h = nodeHeight(node);
        minX = Math.min(minX, node.x);
        minY = Math.min(minY, node.y);
        maxX = Math.max(maxX, node.x + NODE_W);
        maxY = Math.max(maxY, node.y + h);
      });

      return {
        minX: minX,
        minY: minY,
        maxX: maxX,
        maxY: maxY,
        width: Math.max(1, maxX - minX),
        height: Math.max(1, maxY - minY),
      };
    }

    function syncCanvasSize() {
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function layoutCanvas() {
      var template = currentTemplate();
      var stage = canvas.parentElement;
      var width = Math.max(280, stage ? stage.clientWidth : canvas.getBoundingClientRect().width);
      var padX = compact ? 22 : 34;
      var padTop = compact ? 18 : 30;
      var padBottom = compact ? 40 : 52;
      var bounds = getContentBounds(template);
      var height;
      var k;
      var x;
      var y;

      if (!bounds) {
        height = compact ? 190 : 300;
        k = 1;
        x = 0;
        y = 0;
      } else {
        var availableWidth = Math.max(1, width - padX * 2);
        var fitWidthScale = availableWidth / bounds.width;
        var maxScale = compact ? 1.12 : 1.22;
        var maxHeight = compact ? 470 : 640;
        var minHeight = compact ? 210 : 360;

        k = Math.min(fitWidthScale, maxScale);
        height = bounds.height * k + padTop + padBottom;

        if (height > maxHeight) {
          k = Math.max(MIN_K, Math.min(k, (maxHeight - padTop - padBottom) / bounds.height));
          height = maxHeight;
        } else if (height < minHeight) {
          var minScale = (minHeight - padTop - padBottom) / bounds.height;
          if (minScale <= fitWidthScale) {
            k = minScale;
            height = minHeight;
          }
        }

        var renderedWidth = bounds.width * k;
        x = renderedWidth < availableWidth
          ? (width - renderedWidth) / 2 - bounds.minX * k
          : padX - bounds.minX * k;
        y = padTop - bounds.minY * k;
      }

      if (stage) {
        stage.style.height = height + "px";
        stage.style.minHeight = height + "px";
      }
      canvas.style.height = height + "px";

      syncCanvasSize();
      state.transform = { x: x, y: y, k: k };
      draw();
    }

    function fitView() {
      layoutCanvas();
    }

    function drawEdge(edge, nodeMap) {
      var from = nodeMap[edge.from];
      var to = nodeMap[edge.to];
      if (!from || !to) return;

      var fromDef = nodeDef(from.type);
      var toDef = nodeDef(to.type);
      var fromIndex = portIndex(fromDef, "out", edge.fromPort);
      var toIndex = portIndex(toDef, "in", edge.toPort);
      if (fromIndex < 0 || toIndex < 0) return;

      var p1 = portPosition(from, "out", fromIndex);
      var p2 = portPosition(to, "in", toIndex);
      var dx = Math.max(42, Math.abs(p2.x - p1.x) * 0.48);
      var connected = state.nodeId && (edge.from === state.nodeId || edge.to === state.nodeId);
      var hovered = state.hoverId && (edge.from === state.hoverId || edge.to === state.hoverId);

      ctx.save();
      ctx.lineWidth = connected ? 2.4 : hovered ? 2.1 : 1.55;
      ctx.strokeStyle = connected ? "rgba(79,117,98,.95)" : hovered ? "rgba(95,122,107,.8)" : "rgba(116,124,116,.48)";
      if (connected) {
        ctx.shadowColor = "rgba(95,122,107,.25)";
        ctx.shadowBlur = 8;
      }
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.bezierCurveTo(p1.x + dx, p1.y, p2.x - dx, p2.y, p2.x, p2.y);
      ctx.stroke();
      ctx.restore();
    }

    function drawNode(node) {
      var def = nodeDef(node.type);
      var colors = colorFor(node);
      var h = nodeHeight(node);
      var selected = state.nodeId === node.id;
      var hovered = state.hoverId === node.id;

      ctx.save();
      ctx.shadowColor = selected ? "rgba(79,117,98,.22)" : "rgba(45,50,45,.10)";
      ctx.shadowBlur = selected ? 18 : 10;
      ctx.shadowOffsetY = 5;
      roundedRect(node.x, node.y, NODE_W, h, 16);
      ctx.fillStyle = colors.bg;
      ctx.fill();
      ctx.restore();

      roundedRect(node.x, node.y, NODE_W, h, 16);
      ctx.lineWidth = selected ? 2.2 : hovered ? 1.8 : 1.1;
      ctx.strokeStyle = selected ? colors.accent : colors.border;
      ctx.stroke();

      ctx.save();
      roundedRect(node.x, node.y, NODE_W, HEADER_H, 16);
      ctx.clip();
      ctx.fillStyle = colors.soft;
      ctx.fillRect(node.x, node.y, NODE_W, HEADER_H);
      ctx.restore();

      ctx.fillStyle = colors.accent;
      ctx.font = "700 13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      var title = def.label || node.type;
      ctx.fillText(title.length > 13 ? title.slice(0, 12) + "…" : title, node.x + 14, node.y + 19);

      ctx.fillStyle = "rgba(47,51,47,.48)";
      ctx.font = "10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
      ctx.fillText(node.type, node.x + 14, node.y + 32);

      def.inputs.forEach(function (port, index) {
        var p = portPosition(node, "in", index);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = colors.accent;
        ctx.fill();
        ctx.fillStyle = "rgba(47,51,47,.72)";
        ctx.font = "11.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.textAlign = "left";
        ctx.fillText(port.name || port.key, node.x + 14, p.y + 0.5);
      });

      def.outputs.forEach(function (port, index) {
        var p = portPosition(node, "out", index);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4.2, 0, Math.PI * 2);
        ctx.fillStyle = colors.accent;
        ctx.fill();
        ctx.fillStyle = "rgba(47,51,47,.72)";
        ctx.font = "11.5px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(port.name || port.key, node.x + NODE_W - 14, p.y + 0.5);
      });
    }

    function draw() {
      if (!ctx) return;
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, rect.width, rect.height);

      var template = currentTemplate();
      if (!template) return;

      if (!template.nodes.length) {
        ctx.save();
        ctx.fillStyle = "rgba(88, 94, 86, 0.58)";
        ctx.font = "600 15px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("空白画布模板：没有预置节点", rect.width / 2, rect.height / 2 - 12);
        ctx.fillStyle = "rgba(88, 94, 86, 0.42)";
        ctx.font = "13px -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif";
        ctx.fillText(compact ? "可在完整模板图库中选择其他工作流" : "可在左侧选择其他工作流模板查看连线", rect.width / 2, rect.height / 2 + 16);
        ctx.restore();
        return;
      }

      ctx.save();
      ctx.translate(state.transform.x, state.transform.y);
      ctx.scale(state.transform.k, state.transform.k);

      var nodeMap = {};
      template.nodes.forEach(function (node) {
        nodeMap[node.id] = node;
      });

      template.edges.forEach(function (edge) {
        drawEdge(edge, nodeMap);
      });
      template.nodes.forEach(drawNode);

      ctx.restore();
    }

    function renderGroupOptions() {
      if (!groupEl) return;
      groupEl.innerHTML = "";
      var all = el("option", "", "全部分组");
      all.value = "all";
      groupEl.appendChild(all);
      data.groups.forEach(function (group) {
        var option = el("option", "", group.label);
        option.value = group.key;
        groupEl.appendChild(option);
      });
      groupEl.value = state.group;
    }

    function filteredTemplates() {
      var query = state.query.trim().toLowerCase();
      return data.templates.filter(function (template) {
        if (state.group !== "all" && template.group !== state.group) return false;
        if (!query) return true;
        var haystack = [
          template.label,
          template.desc,
          template.key,
          template.group,
          template.nodes.map(function (node) { return node.type; }).join(" "),
        ].join(" ").toLowerCase();
        return haystack.indexOf(query) !== -1;
      });
    }

    function renderList() {
      if (!listEl) return;
      listEl.innerHTML = "";
      var items = filteredTemplates();
      listEl.appendChild(el("div", "flow-gallery__list-title", "工作流模板 · " + items.length));

      if (!items.length) {
        listEl.appendChild(el("div", "flow-gallery__empty", "没有匹配的模板"));
        return;
      }

      items.forEach(function (template) {
        var button = el("button", "flow-gallery__item" + (template.key === state.templateKey ? " is-active" : ""));
        button.type = "button";
        button.appendChild(el("span", "", template.label));
        button.appendChild(el("small", "", template.nodes.length + " 个节点 · " + template.edges.length + " 条连线"));
        button.addEventListener("click", function () {
          state.templateKey = template.key;
          state.nodeId = "";
          renderList();
          renderInspector();
          fitView();
        });
        listEl.appendChild(button);
      });
    }

    function renderInspector() {
      if (!inspectorEl) return;
      inspectorEl.innerHTML = "";
      var template = currentTemplate();
      if (!template) return;

      var node = template.nodes.find(function (item) { return item.id === state.nodeId; });
      if (!node) {
        inspectorEl.appendChild(el("h4", "", template.label));
        inspectorEl.appendChild(el("p", "desc", template.desc || "暂无模板说明。"));
        inspectorEl.appendChild(el("h5", "", "模板信息"));
        inspectorEl.appendChild(el("div", "flow-gallery__param", "模板键：" + template.key));
        inspectorEl.appendChild(el("div", "flow-gallery__param", template.nodes.length + " 个节点 / " + template.edges.length + " 条连线"));
        inspectorEl.appendChild(el("h5", "", "使用提示"));
        inspectorEl.appendChild(el("p", "desc", "在画布中点击任意节点，可查看端口和参数；拖拽空白区域平移，滚轮缩放。"));
        return;
      }

      var def = nodeDef(node.type);
      inspectorEl.appendChild(el("h4", "", def.label || node.type));
      inspectorEl.appendChild(el("p", "desc", def.desc || "暂无节点说明。"));
      inspectorEl.appendChild(el("div", "flow-gallery__param", "类型：" + node.type));

      inspectorEl.appendChild(el("h5", "", "输入端口"));
      if (!def.inputs.length) inspectorEl.appendChild(el("div", "flow-gallery__param", "无输入端口"));
      def.inputs.forEach(function (port) {
        var row = el("div", "flow-gallery__port");
        row.appendChild(el("span", "flow-gallery__dot"));
        row.appendChild(el("span", "", (port.name || port.key) + " · " + port.type + (port.multi ? " · 最多 " + port.max : "")));
        inspectorEl.appendChild(row);
      });

      inspectorEl.appendChild(el("h5", "", "输出端口"));
      if (!def.outputs.length) inspectorEl.appendChild(el("div", "flow-gallery__param", "无输出端口"));
      def.outputs.forEach(function (port) {
        var row = el("div", "flow-gallery__port");
        row.appendChild(el("span", "flow-gallery__dot"));
        row.appendChild(el("span", "", (port.name || port.key) + " · " + port.type));
        inspectorEl.appendChild(row);
      });

      if (def.params.length) {
        inspectorEl.appendChild(el("h5", "", "参数"));
        def.params.forEach(function (param) {
          var value = node.params && Object.prototype.hasOwnProperty.call(node.params, param.key)
            ? node.params[param.key]
            : param.default;
          var text = param.label + "：" + (value === undefined || value === null || value === "" ? "默认" : JSON.stringify(value));
          inspectorEl.appendChild(el("div", "flow-gallery__param", text));
        });
      }
    }

    function eventPoint(event) {
      var rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    }

    function worldPoint(point) {
      return {
        x: (point.x - state.transform.x) / state.transform.k,
        y: (point.y - state.transform.y) / state.transform.k,
      };
    }

    function hitNode(point) {
      var template = currentTemplate();
      if (!template) return null;
      var world = worldPoint(point);
      for (var i = template.nodes.length - 1; i >= 0; i -= 1) {
        var node = template.nodes[i];
        var h = nodeHeight(node);
        if (world.x >= node.x && world.x <= node.x + NODE_W && world.y >= node.y && world.y <= node.y + h) {
          return node;
        }
      }
      return null;
    }

    function zoomAt(point, factor) {
      var nextK = Math.max(MIN_K, Math.min(MAX_K, state.transform.k * factor));
      var ratio = nextK / state.transform.k;
      state.transform.x = point.x - (point.x - state.transform.x) * ratio;
      state.transform.y = point.y - (point.y - state.transform.y) * ratio;
      state.transform.k = nextK;
      draw();
    }

    canvas.addEventListener("pointerdown", function (event) {
      var point = eventPoint(event);
      var hit = hitNode(point);
      state.drag = {
        startX: point.x,
        startY: point.y,
        x: state.transform.x,
        y: state.transform.y,
        moved: false,
        nodeId: hit ? hit.id : "",
        pointerId: event.pointerId,
      };
      canvas.setPointerCapture(event.pointerId);
      canvas.classList.add("is-dragging");
    });

    canvas.addEventListener("pointermove", function (event) {
      var point = eventPoint(event);
      if (state.drag) {
        var dx = point.x - state.drag.startX;
        var dy = point.y - state.drag.startY;
        if (Math.abs(dx) + Math.abs(dy) > 5) state.drag.moved = true;
        if (state.drag.moved) {
          state.transform.x = state.drag.x + dx;
          state.transform.y = state.drag.y + dy;
          draw();
        }
        return;
      }

      var hit = hitNode(point);
      var nextHover = hit ? hit.id : "";
      if (nextHover !== state.hoverId) {
        state.hoverId = nextHover;
        canvas.style.cursor = hit ? "pointer" : "grab";
        draw();
      }
    });

    function endPointer(event) {
      if (!state.drag) return;
      var wasClick = !state.drag.moved;
      var clickedNodeId = state.drag.nodeId;
      state.drag = null;
      canvas.classList.remove("is-dragging");
      try { canvas.releasePointerCapture(event.pointerId); } catch (error) { /* noop */ }

      if (wasClick) {
        state.nodeId = clickedNodeId || "";
        renderInspector();
        draw();
      }
    }

    canvas.addEventListener("pointerup", endPointer);
    canvas.addEventListener("pointercancel", endPointer);
    canvas.addEventListener("pointerleave", function () {
      if (!state.drag && state.hoverId) {
        state.hoverId = "";
        draw();
      }
    });

    canvas.addEventListener("wheel", function (event) {
      event.preventDefault();
      var point = eventPoint(event);
      zoomAt(point, Math.exp(-event.deltaY * 0.0012));
    }, { passive: false });

    canvas.addEventListener("dblclick", fitView);

    zoomInBtn?.addEventListener("click", function () {
      var rect = canvas.getBoundingClientRect();
      zoomAt({ x: rect.width / 2, y: rect.height / 2 }, 1.18);
    });
    zoomOutBtn?.addEventListener("click", function () {
      var rect = canvas.getBoundingClientRect();
      zoomAt({ x: rect.width / 2, y: rect.height / 2 }, 1 / 1.18);
    });
    fitBtn?.addEventListener("click", fitView);

    searchEl?.addEventListener("input", function () {
      state.query = searchEl.value || "";
      renderList();
    });

    groupEl?.addEventListener("change", function () {
      state.group = groupEl.value;
      renderList();
    });

    var resizeTimer = 0;
    window.addEventListener("resize", function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(layoutCanvas, 120);
    });

    renderGroupOptions();
    renderList();
    renderInspector();
    layoutCanvas();
    requestAnimationFrame(layoutCanvas);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(layoutCanvas).catch(function () { /* 字体加载失败时沿用当前布局 */ });
    }
  }

  var dataPromise = fetch(dataUrl)
    .then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    });

  document.querySelectorAll("[data-flow-gallery]").forEach(function (root) {
    dataPromise
      .then(function (data) { createGallery(root, data); })
      .catch(function (error) {
        var listEl = root.querySelector("[data-flow-list]");
        var inspectorEl = root.querySelector("[data-flow-inspector]");
        if (listEl) listEl.innerHTML = '<div class="flow-gallery__empty">模板数据加载失败：' + error.message + "</div>";
        if (inspectorEl) inspectorEl.innerHTML = '<p class="desc">请先运行 node scripts/export-flow-templates.mjs 生成数据。</p>';
        console.error("[flow-gallery]", error);
      });
  });
})();
