/* Exercise the same path gate used by WinMain with scripted Win32 results. */
#include <assert.h>
#include <stdio.h>
#include <wchar.h>
#define MAX_PATH 260
static const wchar_t *module;
static wchar_t cwd[MAX_PATH] = L"inherited";
static int denied, calls;

static unsigned GetModuleFileNameW(void *unused, wchar_t *dest, unsigned capacity)
{
    assert(!unused);
    if (!module)
        return 0;
    if (wcslen(module) >= capacity)
        return capacity;
    wcscpy(dest, module);
    return (unsigned)wcslen(dest);
}

static int SetCurrentDirectoryW(const wchar_t *path)
{
    calls++;
    if (denied)
        return 0;
    wcscpy(cwd, path);
    return 1;
}

#include "../../platform/desktop/launch_dir.h"

int main(void)
{
    wchar_t long_name[MAX_PATH + 1];
    wmemset(long_name, L'a', MAX_PATH);
    long_name[MAX_PATH] = 0;
    assert(!enter_executable_folder());
    module = long_name;
    assert(!enter_executable_folder());
    module = L"game.exe";
    assert(!enter_executable_folder() && calls == 0);
    module = L"C:\\game.exe";
    denied = 1;
    assert(!enter_executable_folder() && calls == 1 && !wcscmp(cwd, L"inherited"));
    denied = 0;
    assert(enter_executable_folder() && !wcscmp(cwd, L"C:\\"));
    module = L"D:\\驿站 01\\game.exe";
    assert(enter_executable_folder() && !wcscmp(cwd, L"D:\\驿站 01\\"));
    module = L"\\\\server\\share\\game.exe";
    assert(enter_executable_folder() && !wcscmp(cwd, L"\\\\server\\share\\"));
    puts("PASS  WinMain folder gate (mocked): root, Unicode, UNC, missing, truncated and denied");
    return 0;
}
