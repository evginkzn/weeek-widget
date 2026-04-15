<script lang="ts">
  export type IconName =
    | "check-circle"
    | "close"
    | "droplet"
    | "eye"
    | "eye-off"
    | "external-link"
    | "key"
    | "moon"
    | "power"
    | "refresh"
    | "settings"
    | "sun"
    | "tasks";

  interface Props {
    name: IconName;
    size?: number;
    title?: string;
    className?: string;
  }

  const icons: Record<IconName, string> = {
    "check-circle": `
      <path d="M9 12l2 2 4-4"></path>
      <circle cx="12" cy="12" r="9"></circle>
    `,
    close: `
      <path d="M18 6L6 18"></path>
      <path d="M6 6l12 12"></path>
    `,
    droplet: `
      <path d="M12 3.5c-2.8 3.4-5 6.5-5 9.2a5 5 0 0 0 10 0c0-2.7-2.2-5.8-5-9.2Z"></path>
    `,
    eye: `
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z"></path>
      <circle cx="12" cy="12" r="2.5"></circle>
    `,
    "eye-off": `
      <path d="M3 3l18 18"></path>
      <path d="M10.6 6.3A10.7 10.7 0 0 1 12 6c6.5 0 10 6 10 6a18.8 18.8 0 0 1-3.3 4.1"></path>
      <path d="M6.6 6.8C3.9 8.4 2 12 2 12s3.5 6 10 6c1.7 0 3.1-.4 4.4-1"></path>
      <path d="M9.9 9.9A3 3 0 0 0 14.1 14.1"></path>
    `,
    "external-link": `
      <path d="M14 5h5v5"></path>
      <path d="M10 14L19 5"></path>
      <path d="M19 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4"></path>
    `,
    key: `
      <circle cx="8.5" cy="15.5" r="3.5"></circle>
      <path d="M12 15.5h9"></path>
      <path d="M18 15.5v-3"></path>
      <path d="M15 15.5v-2"></path>
    `,
    moon: `
      <path d="M20 14.5A7.5 7.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5Z"></path>
    `,
    power: `
      <path d="M12 3v7"></path>
      <path d="M7.8 6.8A7 7 0 1 0 16.2 6.8"></path>
    `,
    refresh: `
      <path d="M20 11a8 8 0 0 0-14.9-3"></path>
      <path d="M4 4v5h5"></path>
      <path d="M4 13a8 8 0 0 0 14.9 3"></path>
      <path d="M20 20v-5h-5"></path>
    `,
    settings: `
      <circle cx="12" cy="12" r="2.7"></circle>
      <path d="M19.4 15a1 1 0 0 0 .2 1.1l.1.1a1.2 1.2 0 0 1 0 1.7l-1.2 1.2a1.2 1.2 0 0 1-1.7 0l-.1-.1a1 1 0 0 0-1.1-.2 1 1 0 0 0-.6.9v.3a1.2 1.2 0 0 1-1.2 1.2h-1.6A1.2 1.2 0 0 1 11 21v-.3a1 1 0 0 0-.6-.9 1 1 0 0 0-1.1.2l-.1.1a1.2 1.2 0 0 1-1.7 0l-1.2-1.2a1.2 1.2 0 0 1 0-1.7l.1-.1a1 1 0 0 0 .2-1.1 1 1 0 0 0-.9-.6H5.4A1.2 1.2 0 0 1 4.2 14v-1.6a1.2 1.2 0 0 1 1.2-1.2h.3a1 1 0 0 0 .9-.6 1 1 0 0 0-.2-1.1l-.1-.1a1.2 1.2 0 0 1 0-1.7l1.2-1.2a1.2 1.2 0 0 1 1.7 0l.1.1a1 1 0 0 0 1.1.2 1 1 0 0 0 .6-.9V5.4A1.2 1.2 0 0 1 12.2 4.2h1.6A1.2 1.2 0 0 1 15 5.4v.3a1 1 0 0 0 .6.9 1 1 0 0 0 1.1-.2l.1-.1a1.2 1.2 0 0 1 1.7 0l1.2 1.2a1.2 1.2 0 0 1 0 1.7l-.1.1a1 1 0 0 0-.2 1.1 1 1 0 0 0 .9.6h.3a1.2 1.2 0 0 1 1.2 1.2V14a1.2 1.2 0 0 1-1.2 1.2h-.3a1 1 0 0 0-.9.6Z"></path>
    `,
    sun: `
      <circle cx="12" cy="12" r="4"></circle>
      <path d="M12 2.5v2"></path>
      <path d="M12 19.5v2"></path>
      <path d="M4.9 4.9l1.4 1.4"></path>
      <path d="M17.7 17.7l1.4 1.4"></path>
      <path d="M2.5 12h2"></path>
      <path d="M19.5 12h2"></path>
      <path d="M4.9 19.1l1.4-1.4"></path>
      <path d="M17.7 6.3l1.4-1.4"></path>
    `,
    tasks: `
      <path d="M9 6h10"></path>
      <path d="M9 12h10"></path>
      <path d="M9 18h10"></path>
      <path d="M5 6h.01"></path>
      <path d="M5 12h.01"></path>
      <path d="M5 18h.01"></path>
    `,
  };

  let { name, size = 16, title, className = "" }: Props = $props();
</script>

<svg
  xmlns="http://www.w3.org/2000/svg"
  width={size}
  height={size}
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.8"
  stroke-linecap="round"
  stroke-linejoin="round"
  class={className}
  aria-hidden={title ? undefined : "true"}
  role={title ? "img" : undefined}
>
  {#if title}
    <title>{title}</title>
  {/if}
  {@html icons[name]}
</svg>
