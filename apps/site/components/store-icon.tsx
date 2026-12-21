/** Los íconos de las tiendas, dibujados acá para no sumar una librería por dos figuras. */
export function StoreIcon({ store }: { store: "play" | "apple" }) {
  if (store === "apple")
    return (
      <svg className="store-icon" viewBox="0 0 384 512" fill="currentColor" aria-hidden>
        <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
      </svg>
    );
  return (
    <svg className="store-icon" viewBox="0 0 24 24" aria-hidden>
      <path fill="#00d3ff" d="M3.6 1.8 13.8 12 3.6 22.2c-.4-.2-.6-.6-.6-1.1V2.9c0-.5.2-.9.6-1.1Z" />
      <path fill="#00f076" d="M17.2 8.6 13.8 12 3.6 1.8c.3-.2.8-.2 1.3.1l12.3 6.7Z" />
      <path fill="#ff3a44" d="M17.2 15.4 4.9 22.1c-.5.3-1 .3-1.3.1L13.8 12l3.4 3.4Z" />
      <path fill="#ffc900" d="m17.2 8.6 3.6 2c.9.5.9 2.3 0 2.8l-3.6 2-3.4-3.4 3.4-3.4Z" />
    </svg>
  );
}
