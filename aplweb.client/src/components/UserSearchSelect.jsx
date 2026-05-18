import { useEffect, useId, useRef } from "react";
import $ from "jquery";
import select2Factory from "select2/dist/js/select2.full.js";
import "select2/dist/css/select2.css";

if (typeof window !== "undefined") {
  window.$ = $;
  window.jQuery = $;
  if (typeof $.fn.select2 !== "function") {
    select2Factory(window, $);
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export default function UserSearchSelect({
  options,
  value,
  onChange,
  placeholder,
  disabled = false,
  allowClear = true,
  error = false,
}) {
  const selectRef = useRef(null);
  const instanceRef = useRef(null);
  const selectId = useId();

  useEffect(() => {
    const element = selectRef.current;
    if (!element) return;

    const jq = $(element);
    instanceRef.current = jq;

    jq.select2({
      width: "100%",
      placeholder,
      allowClear,
      dropdownParent: jq.parent(),
      dropdownAutoWidth: false,
      selectionCssClass: `apl-select2-selection${error ? " apl-select2-selection-error" : ""}`,
      dropdownCssClass: "apl-select2-dropdown",
      matcher(params, data) {
        const rawTerm = params.term?.trim();
        if (!rawTerm) return data;
        if (!data.id) return null;

        const haystack = `${data.text ?? ""} ${data.element?.dataset?.username ?? ""} ${data.element?.dataset?.psoid ?? ""}`;

        try {
          return new RegExp(rawTerm, "i").test(haystack) ? data : null;
        } catch {
          return new RegExp(escapeRegex(rawTerm), "i").test(haystack) ? data : null;
        }
      },
      templateResult(data) {
        if (!data.id) return data.text;

        const username = data.element?.dataset?.username ?? data.text;
        const psoid = data.element?.dataset?.psoid ?? "";
        const note = data.element?.dataset?.note ?? "";

        return $(`
          <div class="apl-select2-option">
            <div class="apl-select2-option__title">${username}</div>
            <div class="apl-select2-option__meta">${psoid}${note ? ` • ${note}` : ""}</div>
          </div>
        `);
      },
      templateSelection(data) {
        if (!data.id) return data.text;

        const username = data.element?.dataset?.username ?? data.text;
        const psoid = data.element?.dataset?.psoid ?? "";
        return `${username}${psoid ? ` (${psoid})` : ""}`;
      },
      escapeMarkup(markup) {
        return markup;
      },
    });

    jq.on("change", () => {
      onChange(jq.val() ?? "");
    });

    jq.val(value || "").trigger("change.select2");
    jq.prop("disabled", disabled).trigger("change.select2");

    return () => {
      jq.off("change");
      jq.select2("destroy");
    };
  }, [allowClear, disabled, error, onChange, placeholder, selectId, value]);

  useEffect(() => {
    if (!instanceRef.current) return;
    instanceRef.current.val(value || "").trigger("change.select2");
  }, [value]);

  useEffect(() => {
    if (!instanceRef.current) return;
    instanceRef.current.prop("disabled", disabled).trigger("change.select2");
  }, [disabled]);

  return (
    <select ref={selectRef} defaultValue={value || ""} data-select-id={selectId}>
      <option value=""></option>
      {options.map((option) => (
        <option
          key={option.id}
          value={option.id}
          data-username={option.username}
          data-psoid={option.psoid}
          data-note={option.note ?? ""}
        >
          {option.username} ({option.psoid})
        </option>
      ))}
    </select>
  );
}
