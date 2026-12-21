#ifndef DESKTOP_LAUNCH_DIR_H
#define DESKTOP_LAUNCH_DIR_H

#include <stdbool.h>
#include <wchar.h>

/* The core uses narrow relative paths even on a non-ANSI install path.
 * Resolve the directory with Win32 wide calls before opening ANY files.
 * Never fall back to a shortcut's working directory on failure. */
static bool enter_executable_folder(void)
{
    wchar_t dir[MAX_PATH];
    size_t n = GetModuleFileNameW(NULL, dir, MAX_PATH);
    if (!n || n >= MAX_PATH)
        return false;
    wchar_t *slash = wcsrchr(dir, L'\\');
    if (!slash)
        return false;
    slash[1] = L'\0';  /* Keep the slash at a drive root (C: alone is relative). */
    return SetCurrentDirectoryW(dir) != 0;
}

#endif
