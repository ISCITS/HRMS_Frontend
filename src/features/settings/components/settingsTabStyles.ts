export const settingsTabBarSx = {
  minHeight: 64,
  borderRadius: "8px",
  borderColor: "#dce8f6",
  overflow: "hidden",
  boxShadow: "0 8px 20px rgba(37, 99, 235, 0.05)",
};

export function getSettingsTabSx(blnActive: boolean) {
  return {
    position: "relative",
    minHeight: 64,
    borderRadius: 0,
    borderRight: "1px solid #dce8f6",
    backgroundColor: blnActive ? "var(--app-primary-soft, #eef5ff)" : "#fff",
    color: blnActive ? "var(--app-primary-color, #1d5d96)" : "#2f4a73",
    textTransform: "none",
    fontWeight: blnActive ? 800 : 700,
    flexDirection: "column",
    gap: 0.25,
    overflow: "hidden",
    transition: "color 180ms ease, background-color 180ms ease, box-shadow 180ms ease",
    "& svg": { fontSize: 23, color: "var(--app-primary-color, #1d5d96)", transition: "transform 180ms ease, color 180ms ease" },
    "&::after": {
      content: '""',
      position: "absolute",
      left: blnActive ? 18 : "50%",
      right: blnActive ? 18 : "50%",
      bottom: 0,
      height: 3,
      borderRadius: "999px 999px 0 0",
      backgroundColor: "var(--app-primary-color, #1d5d96)",
      opacity: blnActive ? 1 : 0,
      transition: "left 260ms cubic-bezier(0.4, 0, 0.2, 1), right 260ms cubic-bezier(0.4, 0, 0.2, 1), opacity 190ms ease, background-color 180ms ease",
    },
    "&:hover": {
      color: "var(--app-primary-color, #1d5d96)",
      backgroundColor: blnActive ? "var(--app-primary-soft, #eef5ff)" : "#f3f4f6",
      boxShadow: blnActive ? "none" : "inset 0 -1px 0 #d1d5db",
      "& svg": { transform: "translateY(-1px)" },
    },
    ...(blnActive && {
      "&:hover::after": { left: 4, right: 4 },
    }),
    "&:focus-visible": {
      outline: "2px solid var(--app-primary-color, #1d5d96)",
      outlineOffset: -2,
    },
  } as const;
}

export const compactTabBarSx = { ...settingsTabBarSx, minHeight: 40 };

export const compactTabsSx = {
  minHeight: 40,
  "& .MuiTabs-indicator": { display: "none" },
};

export function getCompactTabSx(blnActive: boolean) {
  return {
    ...getSettingsTabSx(blnActive),
    opacity: 1,
    minHeight: 40,
    minWidth: 0,
    flex: "0 0 auto",
    maxWidth: "none",
    px: 2,
    py: 0.5,
    fontSize: "0.78rem",
    whiteSpace: "nowrap",
  };
}
