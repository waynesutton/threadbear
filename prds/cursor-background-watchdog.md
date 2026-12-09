# Cursor background command timeout

2026-12-09 08:08 UTC

Keep a quiet Cursor turn alive while its background command still runs. When no tool is open, check for a process started since the first shell call. Keep the existing network check when no process is visible, and cap silence at two hours. Cover both outcomes with the adapter test fixture.
