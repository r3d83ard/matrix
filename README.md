# Macro B Toolpath Simulator (Fanuc OI-MF)

Browser-based simulator for Fanuc-style Macro B programs with 3D toolpath rendering and trace diagnostics.

## Quick Start

```bash
npm install
npm run dev
```

Then open the local Vite URL and:

1. Upload one or more macro files.
2. Select the entry `O` program.
3. Set initial system variables (`#502x`, `#510`, `#526`, `#530`, `#532`, `#533`).
4. Configure per-axis `G31` trigger behavior.
5. Run simulation.

## Supported Scope

- Control flow: assignment, `IF[...] GOTO`, `GOTO`, `WHILE/DO/END`, `G65`, `M99`
- Motion/modes: `G0`, `G1`, `G2`, `G3`, `G31`, `G90`, `G91`, `G94`, `G17`, `G20`, `G21`, `G53`
- Arcs: `IJK` center format
- Multi-file linking for `G65 Pxxxx`
- Fail-fast unsupported-code handling with file/line diagnostics

## `G31` Model

Per axis (`X/Y/Z`), choose:

- `hit` at configured distance
- `no_trigger`

On hit, the move stops early and updates `#5061/#5062/#5063`.

## Test and Build

```bash
npm run test
npm run build
```
