import { PaletteMode } from "@mui/material";
import { createTheme } from "@mui/material/styles";

export type ThemePreset =
  | "ocean"
  | "emerald"
  | "sunset"
  | "violet"
  | "rose"
  | "cyan"
  | "amber"
  | "slate"
  | "indigo"
  | "lime"
  | "vibgyorLight"
  | "softLight";

type PresetColors = {
  lightPrimary: string;
  darkPrimary: string;
  lightSecondary: string;
  darkSecondary: string;
};

const dicPresetMap: Record<ThemePreset, PresetColors> = {
  ocean: {
    lightPrimary: "#2563eb",
    darkPrimary: "#93c5fd",
    lightSecondary: "#1d4ed8",
    darkSecondary: "#bfdbfe"
  },
  emerald: {
    lightPrimary: "#166534",
    darkPrimary: "#86efac",
    lightSecondary: "#0f766e",
    darkSecondary: "#99f6e4"
  },
  sunset: {
    lightPrimary: "#c2410c",
    darkPrimary: "#fdba74",
    lightSecondary: "#be123c",
    darkSecondary: "#fda4af"
  },
  violet: {
    lightPrimary: "#5b21b6",
    darkPrimary: "#c4b5fd",
    lightSecondary: "#7c3aed",
    darkSecondary: "#ddd6fe"
  },
  rose: {
    lightPrimary: "#be123c",
    darkPrimary: "#fda4af",
    lightSecondary: "#9f1239",
    darkSecondary: "#fecdd3"
  },
  cyan: {
    lightPrimary: "#0e7490",
    darkPrimary: "#67e8f9",
    lightSecondary: "#155e75",
    darkSecondary: "#a5f3fc"
  },
  amber: {
    lightPrimary: "#b45309",
    darkPrimary: "#fcd34d",
    lightSecondary: "#92400e",
    darkSecondary: "#fde68a"
  },
  slate: {
    lightPrimary: "#334155",
    darkPrimary: "#cbd5e1",
    lightSecondary: "#475569",
    darkSecondary: "#e2e8f0"
  },
  indigo: {
    lightPrimary: "#3730a3",
    darkPrimary: "#a5b4fc",
    lightSecondary: "#4338ca",
    darkSecondary: "#c7d2fe"
  },
  lime: {
    lightPrimary: "#4d7c0f",
    darkPrimary: "#bef264",
    lightSecondary: "#3f6212",
    darkSecondary: "#d9f99d"
  },
  vibgyorLight: {
    lightPrimary: "#7c83fd",
    darkPrimary: "#c7d2fe",
    lightSecondary: "#ff9f68",
    darkSecondary: "#fed7aa"
  },
  softLight: {
    lightPrimary: "#3b82f6",
    darkPrimary: "#93c5fd",
    lightSecondary: "#14b8a6",
    darkSecondary: "#99f6e4"
  }
};

export const getTheme = (mode: PaletteMode, preset: ThemePreset = "ocean") => {
  const dicPreset = dicPresetMap[preset];
  const strPrimary = mode === "light" ? dicPreset.lightPrimary : dicPreset.darkPrimary;
  const strSecondary = mode === "light" ? dicPreset.lightSecondary : dicPreset.darkSecondary;
  const strFieldLabel = mode === "light" ? "#334155" : "#cbd5e1";

  return createTheme({
    palette: {
      mode,
      primary: {
        main: strPrimary,
        dark: "#1d4ed8",
        light: "#60a5fa"
      },
      secondary: {
        main: strSecondary
      },
      success: {
        main: "#16a34a"
      },
      warning: {
        main: "#f59e0b"
      },
      error: {
        main: "#ef4444"
      },
      divider: mode === "light" ? "#e2e8f0" : "#334155",
      text: {
        primary: mode === "light" ? "#0f172a" : "#e2e8f0",
        secondary: mode === "light" ? "#64748b" : "#94a3b8"
      },
      background: {
        default: mode === "light" ? "#f8fafc" : "#0b1220",
        paper: mode === "light" ? "#ffffff" : "#111827"
      }
    },
    // Toasts sit above everything (header 1100, app menus / side panel 1700-1702, dialogs 1300,
    // tooltips 1500) so a notification is never hidden. Snackbars are portalled to <body> via
    // AppSnackbar, so no parent stacking context can trap them under the header.
    zIndex: {
      snackbar: 2000
    },
    shape: {
      borderRadius: 22
    },
    spacing: 8,
    typography: {
      fontFamily: "'Segoe UI Variable', 'Segoe UI', Arial, sans-serif",
      h4: {
        fontWeight: 700
      },
      h5: {
        fontWeight: 700
      },
      h6: {
        fontWeight: 700
      }
    },
    components: {
      // App-wide notification standard: every toast (save / update / delete / error)
      // shows in the top header line, right side next to the avatar. The header is
      // 56px tall (48px on the compact ESS dashboard), so the toast is kept compact
      // (about 40px) and placed 8px from the top to sit inside that line.
      MuiSnackbar: {
        defaultProps: {
          anchorOrigin: { vertical: "top", horizontal: "right" }
        },
        styleOverrides: {
          anchorOriginTopRight: {
            top: 8,
            right: 8,
            left: "auto",
            "@media (min-width: 600px)": {
              top: 8,
              right: 64
            }
          },
          root: {
            "& .MuiAlert-root": {
              paddingTop: 2,
              paddingBottom: 2,
              alignItems: "center",
              minHeight: 40,
              boxSizing: "border-box"
            },
            "& .MuiSnackbarContent-root": {
              paddingTop: 2,
              paddingBottom: 2,
              minHeight: 40
            }
          }
        }
      },
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            backgroundColor: mode === "light" ? "#f8fafc" : "#0b1220"
          }
        }
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            backgroundColor: mode === "light" ? "#ffffff" : "#111827",
            color: mode === "light" ? "#0f172a" : "#e2e8f0",
            borderRadius: 0,
            boxShadow: "0 6px 20px rgba(15, 23, 42, 0.05)",
            borderBottom: `1px solid ${mode === "light" ? "#e2e8f0" : "#334155"}`
          }
        }
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            borderRadius: 24,
            border: `1px solid ${mode === "light" ? "#e2e8f0" : "#334155"}`,
            boxShadow: "0 8px 24px rgba(0,0,0,0.06)"
          }
        }
      },
      MuiCard: {
        styleOverrides: {
          root: {
            borderRadius: 24,
            border: `1px solid ${mode === "light" ? "#e2e8f0" : "#334155"}`,
            boxShadow: "0 8px 24px rgba(0,0,0,0.06)"
          }
        }
      },
      MuiCardContent: {
        styleOverrides: {
          root: {
            padding: 24,
            "&:last-child": {
              paddingBottom: 24
            }
          }
        }
      },
      MuiButton: {
        defaultProps: {
          disableElevation: true
        },
        styleOverrides: {
          root: {
            borderRadius: "var(--app-button-radius)",
            textTransform: "none",
            fontWeight: "var(--app-button-font-weight)",
            fontSize: "var(--app-button-font-size)",
            minHeight: "var(--app-button-height)",
            padding: "0 var(--app-button-horizontal-padding)"
          },
          containedPrimary: {
            backgroundColor: "var(--app-button-primary-background)",
            color: "var(--app-button-primary-text)",
            boxShadow: "var(--app-button-primary-shadow)",
            "&:hover": {
              backgroundColor: "var(--app-button-primary-hover)"
            }
          },
          outlined: {
            borderColor: "var(--app-button-secondary-border)",
            color: "var(--app-button-secondary-text)",
            "&:hover": {
              borderColor: mode === "light" ? "#94a3b8" : "#64748b",
              backgroundColor: mode === "light" ? "rgba(148,163,184,0.08)" : "rgba(148,163,184,0.12)"
            }
          }
        }
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            backgroundColor: mode === "light" ? "#ffffff" : "#111827",
            borderRight: `1px solid ${mode === "light" ? "#e2e8f0" : "#334155"}`
          }
        }
      },
      MuiListItemButton: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            transition: "all 0.2s ease"
          }
        }
      },
      MuiTextField: {
        defaultProps: {
          size: "small",
          variant: "outlined"
        }
      },
      MuiInputLabel: {
        styleOverrides: {
          root: {
            color: strFieldLabel,
            "&.Mui-focused:not(.Mui-error)": {
              color: strFieldLabel
            }
          }
        }
      },
      MuiFormLabel: {
        styleOverrides: {
          asterisk: {
            color: "#ef4444"
          }
        }
      },
      MuiFormControlLabel: {
        styleOverrides: {
          root: {
            "& > .MuiSwitch-root": {
              order: 2
            },
            "& > .MuiSwitch-root + .MuiFormControlLabel-label": {
              order: 1
            }
          }
        }
      },
      // Plain MUI tables (import previews, detail grids, dialogs) look like the standard list grid
      // (CommonDataGrid): pale-blue 12px bold header, 13px slate body, light row lines. CommonDataGrid
      // and screens that style their own cells keep their sx, which wins over these defaults.
      MuiTableCell: {
        styleOverrides: {
          root: {
            borderBottom: `1px solid ${mode === "light" ? "#edf1f6" : "#334155"}`,
            verticalAlign: "middle"
          },
          head: {
            backgroundColor: mode === "light" ? "#edf3f9" : "#1e293b",
            color: mode === "light" ? "#334155" : "#cbd5e1",
            fontSize: 12,
            fontWeight: 700,
            lineHeight: 1.4
          },
          stickyHeader: {
            backgroundColor: mode === "light" ? "#edf3f9" : "#1e293b"
          },
          body: {
            color: mode === "light" ? "#334155" : "#e2e8f0",
            fontSize: 13
          },
          sizeSmall: {
            paddingTop: 6,
            paddingBottom: 6
          }
        }
      },
      // Dialogs built by hand (imports, previews, confirmations) match CommonMasterDialog: same title,
      // footer spacing, plain Cancel / Close shown as the secondary button, tables in a framed grid.
      MuiDialogTitle: {
        styleOverrides: {
          root: {
            color: mode === "light" ? "#0f172a" : "#e2e8f0",
            fontSize: "1.25rem",
            fontWeight: 700,
            lineHeight: 1.35,
            padding: "12px 24px"
          }
        }
      },
      MuiDialogActions: {
        styleOverrides: {
          root: {
            padding: "16px 24px",
            "& .MuiButton-text.MuiButton-colorPrimary": {
              backgroundColor: "var(--app-button-secondary-background)",
              border: "1px solid var(--app-button-secondary-border)",
              color: "var(--app-button-secondary-text)",
              "&:hover": {
                backgroundColor: "var(--app-grid-row-hover-background)"
              },
              "&.Mui-disabled": {
                opacity: 0.6
              }
            }
          }
        }
      },
      MuiDialogContent: {
        styleOverrides: {
          root: {
            "& .MuiTableContainer-root:not(.MuiPaper-root)": {
              border: `1px solid ${mode === "light" ? "#e8eef5" : "#334155"}`,
              borderRadius: 8
            }
          }
        }
      },
      // Coloured status chips use the soft tones of the list status pills, not solid fills.
      MuiChip: {
        styleOverrides: {
          root: {
            "&.MuiChip-filled:is(.MuiChip-colorSuccess, .MuiChip-colorError, .MuiChip-colorWarning, .MuiChip-colorInfo)": {
              fontWeight: 700
            },
            "&.MuiChip-filled.MuiChip-colorSuccess": {
              backgroundColor: mode === "light" ? "#dcfce7" : "rgba(34,197,94,0.18)",
              color: mode === "light" ? "#15803d" : "#86efac"
            },
            "&.MuiChip-filled.MuiChip-colorError": {
              backgroundColor: mode === "light" ? "#fee2e2" : "rgba(239,68,68,0.18)",
              color: mode === "light" ? "#dc2626" : "#fca5a5"
            },
            "&.MuiChip-filled.MuiChip-colorWarning": {
              backgroundColor: mode === "light" ? "#fef3c7" : "rgba(245,158,11,0.18)",
              color: mode === "light" ? "#b45309" : "#fcd34d"
            },
            "&.MuiChip-filled.MuiChip-colorInfo": {
              backgroundColor: mode === "light" ? "#e0f2fe" : "rgba(14,165,233,0.18)",
              color: mode === "light" ? "#0369a1" : "#7dd3fc"
            },
            "&.MuiChip-filled.MuiChip-colorDefault": {
              backgroundColor: mode === "light" ? "#f1f5f9" : "rgba(148,163,184,0.16)",
              color: mode === "light" ? "#334155" : "#e2e8f0"
            },
            "&.MuiChip-filled .MuiChip-icon": {
              color: "inherit"
            },
            // Clickable chips (filter toggles) keep a visible hover on the soft colours.
            "&.MuiChip-filled.MuiChip-clickable:hover": {
              filter: "brightness(0.95)"
            }
          },
          sizeSmall: {
            "&:is(.MuiChip-colorSuccess, .MuiChip-colorError, .MuiChip-colorWarning, .MuiChip-colorInfo)": {
              fontSize: "0.76rem"
            }
          }
        }
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            borderRadius: 12,
            "&.Mui-focused:not(.Mui-error)": {
              boxShadow: "none"
            },
            "&.Mui-focused:not(.Mui-error) .MuiOutlinedInput-notchedOutline": {
              borderColor: strPrimary,
              borderWidth: 1
            },
            "&.Mui-error, &.Mui-error.Mui-focused": {
              boxShadow: "none"
            },
            "&.Mui-error .MuiOutlinedInput-notchedOutline, &.Mui-error.Mui-focused .MuiOutlinedInput-notchedOutline": {
              borderColor: "#ef4444",
              borderWidth: 1
            }
          }
        }
      }
    }
  });
};
