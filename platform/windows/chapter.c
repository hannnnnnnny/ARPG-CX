// The controller and the two static COM callbacks live on the window's STA.
#define UNICODE
#define COBJMACROS
#include <windows.h>
#include <shlobj.h>
#include <strsafe.h>
#include <WebView2.h>

static HWND window;
static ICoreWebView2Controller *controller;
static WCHAR content[MAX_PATH];
static const WCHAR title[] = L"Draemvorn | Chapter I | Preview " PREVIEW_REVISION;

static void fail(const WCHAR *message, HRESULT hr) {
    WCHAR text[512];
    StringCchPrintfW(text, 512, L"%ls\n(0x%08lX)", message, (unsigned long)hr);
    MessageBoxW(window, text, title, MB_ICONERROR);
    PostQuitMessage(1);
}

static void resize(void) {
    RECT bounds;
    if (controller && GetClientRect(window, &bounds) && !IsIconic(window))
        ICoreWebView2Controller_put_Bounds(controller, bounds);
}

static LRESULT CALLBACK procedure(HWND hwnd, UINT msg, WPARAM wp, LPARAM lp) {
    switch (msg) {
    case WM_SIZE: resize(); break;
    case WM_SETFOCUS:
        if (controller)
            ICoreWebView2Controller_MoveFocus(controller, COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
        break;
    case WM_DESTROY:
        if (controller) {
            ICoreWebView2Controller_Close(controller);
            ICoreWebView2Controller_Release(controller);
            controller = NULL;
        }
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(hwnd, msg, wp, lp);
}

typedef ICoreWebView2CreateCoreWebView2ControllerCompletedHandler ViewReady;
typedef ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler EnvReady;

// Static storage, no dynamic lifetime or aggregation.
#define CALLBACK_METHODS(T, guid) \
    static ULONG WINAPI retain##T(T *self) { (void)self; return 2; } \
    static ULONG WINAPI release##T(T *self) { (void)self; return 1; } \
    static HRESULT WINAPI query##T(T *self, REFIID iid, void **out) { \
        if (!out) return E_POINTER; \
        *out = NULL; \
        if (!IsEqualIID(iid, &IID_IUnknown) && !IsEqualIID(iid, &guid)) return E_NOINTERFACE; \
        *out = self; retain##T(self); return S_OK; \
    }

// Interface identifiers from the pinned SDK's WebView2.h.
static const GUID viewID = {0x6c4819f3,0xc9b7,0x4260,{0x81,0x27,0xc9,0xf5,0xbd,0xe7,0xf6,0x8c}};
static const GUID envID = {0x4e8a3389,0xc9d8,0x4bd2,{0xb6,0xb5,0x12,0x4f,0xee,0x6c,0xc1,0x4d}};
static const GUID web3ID = {0xa0d6df20,0x3b92,0x416d,{0xaa,0x0c,0x43,0x7a,0x9c,0x72,0x78,0x57}};
CALLBACK_METHODS(ViewReady, viewID)
CALLBACK_METHODS(EnvReady, envID)

static HRESULT WINAPI viewReady(ViewReady *self, HRESULT hr, ICoreWebView2Controller *view) {
    (void)self;
    if (FAILED(hr) || !view) {
        fail(L"Could not open WebView2. Update the Evergreen Runtime.", hr);
        return S_OK;
    }
    controller = view;
    ICoreWebView2Controller_AddRef(view);
    resize();
    ICoreWebView2 *web = NULL;
    ICoreWebView2_3 *web3 = NULL;
    hr = ICoreWebView2Controller_get_CoreWebView2(view, &web);
    if (SUCCEEDED(hr)) hr = ICoreWebView2_QueryInterface(web, &web3ID, (void**)&web3);
    if (SUCCEEDED(hr)) hr = ICoreWebView2_3_SetVirtualHostNameToFolderMapping(
        web3, L"draemvorn.example", content, COREWEBVIEW2_HOST_RESOURCE_ACCESS_KIND_DENY);
    if (SUCCEEDED(hr)) hr = ICoreWebView2_Navigate(web, L"https://draemvorn.example/index.html");
    if (FAILED(hr)) fail(L"Cannot load the chapter. Check the files and WebView2 version.", hr);
    else ICoreWebView2Controller_MoveFocus(view, COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
    if (web3) ICoreWebView2_3_Release(web3);
    if (web) ICoreWebView2_Release(web);
    return S_OK;
}

static HRESULT WINAPI envReady(EnvReady *self, HRESULT hr, ICoreWebView2Environment *env) {
    (void)self;
    static ICoreWebView2CreateCoreWebView2ControllerCompletedHandlerVtbl methods =
        {queryViewReady, retainViewReady, releaseViewReady, viewReady};
    static ViewReady callback = {&methods};
    if (SUCCEEDED(hr) && env)
        hr = ICoreWebView2Environment_CreateCoreWebView2Controller(env, window, &callback);
    if (FAILED(hr) || !env) fail(L"Check WebView2 Evergreen and LocalAppData permissions.", hr);
    return S_OK;
}

int WINAPI WinMain(HINSTANCE instance, HINSTANCE old, LPSTR args, int show) {
    (void)old; (void)args;
    WCHAR file[MAX_PATH], profile[MAX_PATH];
    DWORD n = GetModuleFileNameW(NULL, file, MAX_PATH);
    if (!n || n >= MAX_PATH || !wcsrchr(file, L'\\')) return 1;
    *wcsrchr(file, L'\\') = 0;
    if (FAILED(StringCchPrintfW(content, MAX_PATH, L"%ls\\chapter", file)) ||
        FAILED(StringCchPrintfW(file, MAX_PATH, L"%ls\\index.html", content)) ||
        GetFileAttributesW(file) == INVALID_FILE_ATTRIBUTES) {
        fail(L"Extract the entire ZIP into a short local path. Missing chapter/index.html.", E_FAIL);
        return 1;
    }
    if (FAILED(SHGetFolderPathW(NULL, CSIDL_LOCAL_APPDATA, NULL, 0, profile)) ||
        FAILED(StringCchCatW(profile, MAX_PATH, L"\\Draemvorn-Chapter1-Preview"))) {
        fail(L"Cannot locate the private profile.", E_FAIL);
        return 1;
    }
    if (FAILED(CoInitializeEx(NULL, COINIT_APARTMENTTHREADED))) return 1;
    WNDCLASSW wc = {.lpfnWndProc=procedure, .hInstance=instance, .lpszClassName=L"DraemvornChapter",
                    .hCursor=LoadCursorW(NULL, IDC_ARROW), .hbrBackground=GetStockObject(BLACK_BRUSH)};
    if (!RegisterClassW(&wc)) return 1;
    window = CreateWindowW(wc.lpszClassName, title, WS_OVERLAPPEDWINDOW, CW_USEDEFAULT,
                           CW_USEDEFAULT, 1280, 800, NULL, NULL, instance, NULL);
    if (!window) return 1;
    ShowWindow(window, show);
    static ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandlerVtbl methods =
        {queryEnvReady, retainEnvReady, releaseEnvReady, envReady};
    static EnvReady callback = {&methods};
    HRESULT hr = CreateCoreWebView2EnvironmentWithOptions(NULL, profile, NULL, &callback);
    if (FAILED(hr)) fail(L"Install Microsoft Edge WebView2 Evergreen Runtime (x64).", hr);
    MSG msg = {0};
    while (GetMessageW(&msg, NULL, 0, 0) > 0) {
        TranslateMessage(&msg);
        DispatchMessageW(&msg);
    }
    if (IsWindow(window)) DestroyWindow(window);
    CoUninitialize();
    return (int)msg.wParam;
}
