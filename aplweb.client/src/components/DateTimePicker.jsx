import { useEffect, useRef } from "react";
import flatpickr from "flatpickr";
import "flatpickr/dist/flatpickr.min.css";

function toInputValue(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export default function DateTimePicker({ value, onChange }) {
  const inputRef = useRef(null);

  useEffect(() => {
    if (!inputRef.current) return undefined;

    const instance = flatpickr(inputRef.current, {
      enableTime: true,
      dateFormat: "Y-m-d H:i",
      altInput: true,
      altFormat: "d M Y, H:i",
      time_24hr: true,
      defaultDate: value,
      onChange: ([selectedDate]) => {
        if (selectedDate) {
          onChange(toInputValue(selectedDate));
        }
      },
    });

    return () => instance.destroy();
  }, [onChange]);

  useEffect(() => {
    if (!inputRef.current?._flatpickr) return;
    inputRef.current._flatpickr.setDate(value, false);
  }, [value]);

  return <input ref={inputRef} className="apl-flatpickr-input" />;
}
