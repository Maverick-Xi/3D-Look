// Lightweight, windowed WebView2 host. Pages and data are supplied as IStreams.
// No listening socket, filesystem route, command interpreter or installer.
#define UNICODE
#define _UNICODE
#define NOMINMAX
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <shellapi.h>
#include <shlobj.h>
#include <shlwapi.h>
#include <wrl.h>
#include <algorithm>
#include <filesystem>
#include <map>
#include <memory>
#include <set>
#include <string>
#include <vector>
#include <WebView2.h>
#include <WebView2EnvironmentOptions.h>
using Microsoft::WRL::Callback;
using Microsoft::WRL::ComPtr;
using std::wstring;
using std::vector;
namespace fs = std::filesystem;

namespace {
constexpr wchar_t AppUrl[] = L"https://3d-look.invalid/index.html";
constexpr wchar_t DataUrl[] = L"https://3d-look.invalid/data/";
constexpr UINT WM_PICK = WM_APP + 21, WM_SAVE = WM_APP + 22;
HWND window;
ComPtr<ICoreWebView2Environment> env;
ComPtr<ICoreWebView2Controller> controller;
ComPtr<ICoreWebView2> web;
bool full=false;
bool langEn=PRIMARYLANGID(GetUserDefaultUILanguage())!=LANG_CHINESE;
const wchar_t* tr(const wchar_t* zh,const wchar_t* en){return langEn?en:zh;}
WINDOWPLACEMENT placement{sizeof(WINDOWPLACEMENT)};
LONG_PTR normalStyle=0;
vector<fs::path> pending;
wstring edraw;
unsigned batch=0;
struct Record { fs::path path; bool implicit; };
std::map<wstring,Record> allowed;

struct Wide {
    wchar_t* value=nullptr;
    ~Wide(){CoTaskMemFree(value);}
    wstring str() const {return value?value:L"";}
};
wstring lower(wstring s){
    if(!s.empty()) CharLowerBuffW(s.data(),(DWORD)s.size());
    return s;
}
wstring quote(const wstring& text){
    wstring out=L"\"";
    for(wchar_t c:text){
        if(c==L'\\'||c==L'"')out+=L'\\';
        if(c<32||c==0x2028||c==0x2029){
            wchar_t escaped[7]{};
            swprintf_s(escaped,L"\\u%04x",unsigned(c));
            out+=escaped;
        } else out+=c;
    }
    return out+L'"';
}
bool fileOK(const fs::path& p){
    DWORD a=GetFileAttributesW(p.c_str());
    return a!=INVALID_FILE_ATTRIBUTES && !(a&FILE_ATTRIBUTE_DIRECTORY);
}
bool supported(const fs::path& p){
    static const std::set<wstring> types{L".sldprt",L".sldasm",L".slddrw",L".stp",L".step",
        L".p21",L".igs",L".iges",L".brp",L".brep",L".obj",L".stl",L".glb"};
    return types.count(lower(p.extension().wstring()))!=0;
}
void send(const wstring& json){if(web)web->PostWebMessageAsJson(json.c_str());}
void report(const wstring& message){send(L"{\"type\":\"error\",\"message\":"+quote(message)+L"}");}
void fatal(const wchar_t* message){
    MessageBoxW(window,message,L"3D Look",MB_OK|MB_ICONWARNING);
    if(IsWindow(window))PostMessageW(window,WM_CLOSE,0,0);
}
void resize(){
    if(!controller||IsIconic(window))return;
    RECT rc{};
    GetClientRect(window,&rc);
    controller->put_Bounds(rc);
}
void fullscreen(){
    if(!full){
        GetWindowPlacement(window,&placement);
        normalStyle=GetWindowLongPtrW(window,GWL_STYLE);
        MONITORINFO mon{sizeof(MONITORINFO)};
        GetMonitorInfoW(MonitorFromWindow(window,MONITOR_DEFAULTTONEAREST),&mon);
        RECT r=mon.rcMonitor;
        SetWindowLongPtrW(window,GWL_STYLE,normalStyle&~WS_OVERLAPPEDWINDOW);
        SetWindowPos(window,HWND_TOP,r.left,r.top,r.right-r.left,r.bottom-r.top,SWP_FRAMECHANGED|SWP_NOOWNERZORDER);
    }else{
        SetWindowLongPtrW(window,GWL_STYLE,normalStyle);
        SetWindowPlacement(window,&placement);
        SetWindowPos(window,nullptr,0,0,0,0,SWP_NOZORDER|SWP_NOMOVE|SWP_NOSIZE|SWP_FRAMECHANGED);
    }
    full=!full;
    resize();
    send(full?L"{\"type\":\"fullscreen\",\"on\":true}":L"{\"type\":\"fullscreen\",\"on\":false}");
}

// A file supplied to the parser cannot name an executable. Discover the local
// installation via the machine-wide eDrawings control registration.
wstring edrawPath(){
    const auto query=[](const wstring& key){
        wchar_t value[4096]{}; DWORD cb=sizeof(value);
        if(RegGetValueW(HKEY_LOCAL_MACHINE,(L"SOFTWARE\\Classes\\"+key).c_str(),nullptr,
             RRF_RT_REG_SZ,nullptr,value,&cb)!=ERROR_SUCCESS)return wstring();
        return wstring(value);
    };
    auto cls=query(L"EModelView.EModelViewControl\\CLSID");
    if(cls.empty())return {};
    auto dll=query(L"CLSID\\"+cls+L"\\InprocServer32");
    if(dll.empty()||PathIsUNCW(dll.c_str()))return {};
    auto exe=fs::path(dll).parent_path()/L"EModelViewer.exe";
    return exe.is_absolute()&&fileOK(exe)?exe.wstring():wstring();
}
void openEdraw(const wstring& id){
    const auto i=allowed.find(id);
    if(i==allowed.end()||i->second.implicit||edraw.empty())return;
    const auto& path=i->second.path;
    const auto ext=lower(path.extension().wstring());
    if((ext!=L".sldasm"&&ext!=L".sldprt"&&ext!=L".slddrw")||!fileOK(path))return;
    const wstring arg=L"\""+path.wstring()+L"\"";
    if(INT_PTR(ShellExecuteW(window,L"open",edraw.c_str(),arg.c_str(),nullptr,SW_SHOWNORMAL))<=32)
        report(tr(L"本机 eDrawings 未能打开文件。",L"eDrawings could not open this file."));
}

// Only records from user selections are served. On opening an assembly, index
// sibling part names in the same directory. Never resolve embedded absolute paths.
void openFiles(const vector<fs::path>& choices){
    if(choices.empty())return;
    vector<Record> list;
    std::set<wstring> paths, names;
    fs::path assembly;
    for(const auto& raw:choices){
        std::error_code ec;
        auto path=fs::absolute(raw,ec).lexically_normal();
        if(ec||!supported(path)||!fileOK(path)||!paths.insert(lower(path.wstring())).second)continue;
        if(assembly.empty()&&lower(path.extension().wstring())==L".sldasm")assembly=path;
        list.push_back({path,false});
        names.insert(lower(path.filename().wstring()));
        if(list.size()>=8192)break;
    }
    if(list.empty()){
        report(tr(L"未找到支持的模型，请选择 SLDPRT、SLDASM、SLDDRW、STEP、STP 或网格文件。",L"No supported models found. Choose a SOLIDWORKS, STEP, IGES, BREP or mesh file."));
        return;
    }
    if(!assembly.empty()&&!PathIsUNCW(assembly.c_str())&&GetDriveTypeW(assembly.root_path().c_str())!=DRIVE_REMOTE){
        const auto dir=assembly.parent_path();
        WIN32_FIND_DATAW data{};
        HANDLE find=FindFirstFileW((dir/L"*.sldprt").c_str(),&data);
        if(find!=INVALID_HANDLE_VALUE){
            do{
                if(data.dwFileAttributes&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT|FILE_ATTRIBUTE_OFFLINE))continue;
                if(!names.insert(lower(data.cFileName)).second)continue;
                auto p=dir/data.cFileName;
                if(lower(p.extension().wstring())==L".sldprt")list.push_back({p,true});
            }while(list.size()<8192&&FindNextFileW(find,&data));
            FindClose(find);
        }
    }
    ++batch;
    if(batch>3) {
        const auto prefix=std::to_wstring(batch-3)+L"/";
        for(auto i=allowed.begin();i!=allowed.end();)
            if(i->first.rfind(prefix,0)==0)i=allowed.erase(i);else ++i;
    }
    wstring json=L"{\"type\":\"files\",\"files\":[";
    unsigned number=0;
    for(const auto& rec:list){
        std::error_code ec;
        auto bytes=fs::file_size(rec.path,ec);
        if(ec)continue;
        if(number)json+=L',';
        auto id=std::to_wstring(batch)+L"/"+std::to_wstring(number++);
        allowed.emplace(id,rec);
        json+=L"{\"name\":"+quote(rec.path.filename().wstring())+L",\"size\":"+std::to_wstring(bytes)+
              L",\"url\":"+quote(DataUrl+id)+L",\"sibling\":"+(rec.implicit?L"true":L"false")+L"}";
    }
    if(!number){report(tr(L"没有可读取的模型。",L"No readable models found."));return;}
    send(json+L"]}");
}
void pick(){
    ComPtr<IFileOpenDialog> dlg;
    if(FAILED(CoCreateInstance(CLSID_FileOpenDialog,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&dlg))))return;
    FILEOPENDIALOGOPTIONS opts{};dlg->GetOptions(&opts);
    dlg->SetOptions(opts|FOS_ALLOWMULTISELECT|FOS_FILEMUSTEXIST|FOS_FORCEFILESYSTEM|FOS_DONTADDTORECENT);
    COMDLG_FILTERSPEC filters[]={
        {tr(L"支持的模型",L"Supported models"),L"*.sldprt;*.sldasm;*.slddrw;*.step;*.stp;*.p21;*.iges;*.igs;*.brep;*.brp;*.stl;*.obj;*.glb"},
        {tr(L"SolidWorks 文件",L"SOLIDWORKS files"),L"*.sldprt;*.sldasm;*.slddrw"},
        {tr(L"STEP 文件",L"STEP files"),L"*.step;*.stp;*.p21"},
        {tr(L"IGES / BREP 文件",L"IGES / BREP files"),L"*.igs;*.iges;*.brep;*.brp"},
        {tr(L"三角网格",L"Triangle meshes"),L"*.stl;*.obj;*.glb"}
    };
    dlg->SetFileTypes(ARRAYSIZE(filters),filters);
    dlg->SetTitle(tr(L"打开模型 · 可同时选择装配体及引用零件",L"Open a model · You can select the assembly and its referenced parts together"));
    if(FAILED(dlg->Show(window)))return;
    ComPtr<IShellItemArray> arr;
    if(FAILED(dlg->GetResults(&arr)))return;
    DWORD count=0;arr->GetCount(&count);
    vector<fs::path> paths;
    for(DWORD i=0;i<count&&i<8192;i++){
        ComPtr<IShellItem> item;
        Wide path;
        if(SUCCEEDED(arr->GetItemAt(i,&item))&&SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH,&path.value)))paths.emplace_back(path.str());
    }
    openFiles(paths);
}
struct SaveRequest{
    ComPtr<ICoreWebView2DownloadStartingEventArgs> args;
    ComPtr<ICoreWebView2Deferral> deferral;
    void run(){
        Wide proposed;
        args->get_ResultFilePath(&proposed.value);
        const fs::path name=fs::path(proposed.str()).filename();
        auto ext=lower(name.extension().wstring());
        bool success=false;
        ComPtr<IFileSaveDialog> dlg;
        if((ext==L".png"||ext==L".glb")&&SUCCEEDED(CoCreateInstance(CLSID_FileSaveDialog,nullptr,CLSCTX_INPROC_SERVER,IID_PPV_ARGS(&dlg)))){
            const bool png=ext==L".png";
            const COMDLG_FILTERSPEC filter{png?tr(L"PNG 图片",L"PNG image"):tr(L"GLB 模型",L"GLB model"),png?L"*.png":L"*.glb"};
            FILEOPENDIALOGOPTIONS opts{};dlg->GetOptions(&opts);
            dlg->SetOptions(opts|FOS_FORCEFILESYSTEM|FOS_STRICTFILETYPES|FOS_OVERWRITEPROMPT|FOS_DONTADDTORECENT);
            dlg->SetTitle(png?tr(L"保存视图截图",L"Save screenshot"):tr(L"保存轻量 GLB",L"Save GLB"));
            dlg->SetFileTypes(1,&filter);
            dlg->SetDefaultExtension(png?L"png":L"glb");
            dlg->SetFileName(name.c_str());
            ComPtr<IShellItem> item;
            Wide path;
            if(SUCCEEDED(dlg->Show(window))&&SUCCEEDED(dlg->GetResult(&item))&&
               SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH,&path.value))&&
               lower(fs::path(path.str()).extension().wstring())==ext)
                success=SUCCEEDED(args->put_ResultFilePath(path.value));
        }
        args->put_Handled(TRUE);
        if(!success)args->put_Cancel(TRUE);
        deferral->Complete();
    }
};

HRESULT resource(ICoreWebView2*,ICoreWebView2WebResourceRequestedEventArgs* e){
    ComPtr<ICoreWebView2WebResourceRequest> request;
    if(FAILED(e->get_Request(&request)))return E_FAIL;
    Wide raw;request->get_Uri(&raw.value);
    auto url=raw.str();
    if(url.rfind(L"blob:",0)==0||url.rfind(L"data:",0)==0)return S_OK;
    ComPtr<IStream> stream;
    wstring type=L"application/octet-stream";
    if(url==AppUrl||url==L"https://3d-look.invalid/occt.wasm.gz"){
        HRSRC rs=FindResourceW(nullptr,MAKEINTRESOURCEW(url==AppUrl?100:102),RT_RCDATA);
        if(rs){
            auto data=static_cast<const BYTE*>(LockResource(LoadResource(nullptr,rs)));
            stream.Attach(SHCreateMemStream(data,SizeofResource(nullptr,rs)));
            if(url==AppUrl)type=L"text/html; charset=utf-8";
        }
    }else if(url.rfind(DataUrl,0)==0){
        auto i=allowed.find(url.substr(wcslen(DataUrl)));
        if(i!=allowed.end()){
            auto& record=i->second;
            const auto attr=GetFileAttributesW(record.path.c_str());
            if(attr!=INVALID_FILE_ATTRIBUTES&&(!record.implicit||!(attr&FILE_ATTRIBUTE_REPARSE_POINT)))
                SHCreateStreamOnFileEx(record.path.c_str(),STGM_READ|STGM_SHARE_DENY_NONE,0,FALSE,nullptr,&stream);
        }
    }
    ComPtr<ICoreWebView2WebResourceResponse> response;
    const auto headers=L"Content-Type: "+type+L"\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n";
    auto hr=env->CreateWebResourceResponse(stream.Get(),stream?200:404,stream?L"OK":L"Not Found",headers.c_str(),&response);
    if(FAILED(hr))return hr;
    return e->put_Response(response.Get());
}
HRESULT message(ICoreWebView2*,ICoreWebView2WebMessageReceivedEventArgs* args){
    Wide source,payload;
    args->get_Source(&source.value);
    if(source.str()!=AppUrl||FAILED(args->TryGetWebMessageAsString(&payload.value)))return S_OK;
    const auto msg=payload.str();
    if(msg==L"ready"){
        send(wstring(L"{\"type\":\"init\",\"edrawings\":")+(edraw.empty()?L"false":L"true")+
             L",\"hasFiles\":"+(pending.empty()?L"false":L"true")+L"}");
        if(!pending.empty()){openFiles(pending);pending.clear();}
    }else if(msg==L"language/en")langEn=true;
    else if(msg==L"language/zh")langEn=false;
    else if(msg==L"pick")PostMessageW(window,WM_PICK,0,0);
    else if(msg==L"fullscreen")fullscreen();
    else if(msg==L"openRepository"){
        if(INT_PTR(ShellExecuteW(window,L"open",L"https://github.com/Maverick-Xi/3D-Look",nullptr,nullptr,SW_SHOWNORMAL))<=32)
            report(tr(L"无法打开浏览器。请访问 github.com/Maverick-Xi/3D-Look",L"Could not open the browser. Visit github.com/Maverick-Xi/3D-Look"));
    }
    else if(msg.rfind(L"edraw/",0)==0)openEdraw(msg.substr(6));
    else if(msg==L"drop"){
        ComPtr<ICoreWebView2WebMessageReceivedEventArgs2> args2;
        ComPtr<ICoreWebView2ObjectCollectionView> paths;
        if(FAILED(args->QueryInterface(IID_PPV_ARGS(&args2)))||FAILED(args2->get_AdditionalObjects(&paths))||!paths)return S_OK;
        UINT32 count=0;paths->get_Count(&count);
        vector<fs::path> list;
        for(UINT32 i=0;i<count&&i<8192;i++){
            ComPtr<IUnknown> obj;
            ComPtr<ICoreWebView2File> file;
            Wide path;
            if(SUCCEEDED(paths->GetValueAtIndex(i,&obj))&&SUCCEEDED(obj.As(&file))&&SUCCEEDED(file->get_Path(&path.value)))list.emplace_back(path.str());
        }
        if(!list.empty())openFiles(list);else report(tr(L"无法读取拖入的文件，请使用「打开模型」。",L"Unable to read the dropped file. Use Open model instead."));
    }
    return S_OK;
}

HRESULT configure(ICoreWebView2Controller* c){
    controller=c;
    if(FAILED(controller->get_CoreWebView2(&web))||!web)return E_FAIL;
    ComPtr<ICoreWebView2Settings> settings;
    if(SUCCEEDED(web->get_Settings(&settings))){
        settings->put_AreDefaultContextMenusEnabled(FALSE);
        settings->put_IsStatusBarEnabled(FALSE);
        settings->put_IsZoomControlEnabled(FALSE);
        settings->put_AreDevToolsEnabled(FALSE);
        settings->put_IsBuiltInErrorPageEnabled(FALSE);
        settings->put_AreHostObjectsAllowed(FALSE);
        ComPtr<ICoreWebView2Settings3> s3;
        if(SUCCEEDED(settings.As(&s3)))s3->put_AreBrowserAcceleratorKeysEnabled(FALSE);
        ComPtr<ICoreWebView2Settings4> s4;
        if(SUCCEEDED(settings.As(&s4))){
            s4->put_IsGeneralAutofillEnabled(FALSE);
            s4->put_IsPasswordAutosaveEnabled(FALSE);
        }
        ComPtr<ICoreWebView2Settings5> s5;
        if(SUCCEEDED(settings.As(&s5)))s5->put_IsPinchZoomEnabled(FALSE);
    }
    EventRegistrationToken token{};
    ComPtr<ICoreWebView2_22> v22;
    if(SUCCEEDED(web.As(&v22))){
        if(FAILED(v22->AddWebResourceRequestedFilterWithRequestSourceKinds(L"*",COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
            COREWEBVIEW2_WEB_RESOURCE_REQUEST_SOURCE_KINDS_ALL)))return E_FAIL;
    }else if(FAILED(web->AddWebResourceRequestedFilter(L"*",COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)))return E_FAIL;
    if(FAILED(web->add_WebResourceRequested(Callback<ICoreWebView2WebResourceRequestedEventHandler>(resource).Get(),&token)))return E_FAIL;
    if(FAILED(web->add_WebMessageReceived(Callback<ICoreWebView2WebMessageReceivedEventHandler>(message).Get(),&token)))return E_FAIL;
    web->add_NavigationStarting(Callback<ICoreWebView2NavigationStartingEventHandler>(
        [](ICoreWebView2*,ICoreWebView2NavigationStartingEventArgs* a)->HRESULT{
            Wide requested;a->get_Uri(&requested.value);
            if(requested.str()!=AppUrl)a->put_Cancel(TRUE);
            return S_OK;
        }).Get(),&token);
    web->add_NewWindowRequested(Callback<ICoreWebView2NewWindowRequestedEventHandler>(
        [](ICoreWebView2*,ICoreWebView2NewWindowRequestedEventArgs* a)->HRESULT{return a->put_Handled(TRUE);}).Get(),&token);
    web->add_PermissionRequested(Callback<ICoreWebView2PermissionRequestedEventHandler>(
        [](ICoreWebView2*,ICoreWebView2PermissionRequestedEventArgs* a)->HRESULT{return a->put_State(COREWEBVIEW2_PERMISSION_STATE_DENY);}).Get(),&token);
    web->add_DocumentTitleChanged(Callback<ICoreWebView2DocumentTitleChangedEventHandler>(
        [](ICoreWebView2* v,IUnknown*)->HRESULT{
            Wide title;v->get_DocumentTitle(&title.value);
            if(title.value) SetWindowTextW(window,title.value);
            return S_OK;
        }).Get(),&token);
    ComPtr<ICoreWebView2_4> v4;
    if(SUCCEEDED(web.As(&v4)))v4->add_DownloadStarting(Callback<ICoreWebView2DownloadStartingEventHandler>(
        [](ICoreWebView2*,ICoreWebView2DownloadStartingEventArgs* a)->HRESULT{
            auto req=std::make_unique<SaveRequest>();
            req->args=a;
            if(SUCCEEDED(a->GetDeferral(&req->deferral))){
                if(PostMessageW(window,WM_SAVE,0,reinterpret_cast<LPARAM>(req.get())))req.release();
                else {a->put_Cancel(TRUE);req->deferral->Complete();}
            }else a->put_Cancel(TRUE);
            return S_OK;
        }).Get(),&token);
    controller->add_AcceleratorKeyPressed(Callback<ICoreWebView2AcceleratorKeyPressedEventHandler>(
        [](ICoreWebView2Controller*,ICoreWebView2AcceleratorKeyPressedEventArgs* a)->HRESULT{
            UINT key=0;a->get_VirtualKey(&key);
            COREWEBVIEW2_KEY_EVENT_KIND k{};a->get_KeyEventKind(&k);
            if(k==COREWEBVIEW2_KEY_EVENT_KIND_KEY_DOWN&&key==VK_F11){
                a->put_Handled(TRUE);PostMessageW(window,WM_APP+24,0,0);
            }
            return S_OK;
        }).Get(),&token);
    resize();
    controller->put_IsVisible(TRUE);
    controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);
    return web->Navigate(AppUrl);
}

LRESULT CALLBACK proc(HWND h,UINT m,WPARAM wp,LPARAM lp){
    switch(m){
    case WM_SIZE:
        if(controller)controller->put_IsVisible(wp!=SIZE_MINIMIZED);
        resize();
        return 0;
    case WM_MOVE:if(controller)controller->NotifyParentWindowPositionChanged();return 0;
    case WM_SETFOCUS:if(controller)controller->MoveFocus(COREWEBVIEW2_MOVE_FOCUS_REASON_PROGRAMMATIC);return 0;
    case WM_GETMINMAXINFO:{
        auto mmi=reinterpret_cast<MINMAXINFO*>(lp);
        mmi->ptMinTrackSize={410,372};
        return 0;
    }
    case WM_DPICHANGED:{
        const auto* r=reinterpret_cast<RECT*>(lp);
        SetWindowPos(h,nullptr,r->left,r->top,r->right-r->left,r->bottom-r->top,SWP_NOACTIVATE|SWP_NOZORDER);
        return 0;
    }
    case WM_PICK:pick();return 0;
    case WM_SAVE:{
        std::unique_ptr<SaveRequest> req(reinterpret_cast<SaveRequest*>(lp));
        req->run();
        return 0;
    }
    case WM_APP+24:fullscreen();return 0;
    case WM_DESTROY:
        if(controller)controller->Close();
        web.Reset();controller.Reset();env.Reset();
        PostQuitMessage(0);
        return 0;
    }
    return DefWindowProcW(h,m,wp,lp);
}
}

int WINAPI wWinMain(HINSTANCE instance,HINSTANCE,PWSTR,int show){
    if(FAILED(OleInitialize(nullptr)))return 1;
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
    int n=0;
    wchar_t** argv=CommandLineToArgvW(GetCommandLineW(),&n);
    for(int i=1;i<n;i++)pending.emplace_back(argv[i]);
    LocalFree(argv);
    edraw=edrawPath();
    WNDCLASSEXW wc{sizeof(wc)};
    wc.lpfnWndProc=proc;wc.hInstance=instance;wc.lpszClassName=L"ThreeDLookWindow";
    wc.hIcon=LoadIconW(instance,MAKEINTRESOURCEW(101));
    wc.hIconSm=wc.hIcon;
    wc.hCursor=LoadCursorW(nullptr,IDC_ARROW);
    wc.hbrBackground=static_cast<HBRUSH>(GetStockObject(WHITE_BRUSH));
    if(!RegisterClassExW(&wc))return 2;
    RECT work{};SystemParametersInfoW(SPI_GETWORKAREA,0,&work,0);
    const int sw=work.right-work.left, sh=work.bottom-work.top, dpi=(int)GetDpiForSystem();
    const int w=std::min(sw*95/100,1440*dpi/96),h=std::min(sh*94/100,955*dpi/96);
    window=CreateWindowExW(0,wc.lpszClassName,L"3D Look",WS_OVERLAPPEDWINDOW,work.left+(sw-w)/2,work.top+(sh-h)/2,
        w,h,nullptr,nullptr,instance,nullptr);
    if(!window)return 3;
    ShowWindow(window,show);
    UpdateWindow(window);
    Wide root;
    if(FAILED(SHGetKnownFolderPath(FOLDERID_LocalAppData,KF_FLAG_CREATE,nullptr,&root.value)))return 4;
    auto profile=fs::path(root.str())/L"3D Look"/L"WebView2";
    auto options=Microsoft::WRL::Make<CoreWebView2EnvironmentOptions>();
    options->put_AdditionalBrowserArguments(L"--disable-background-networking --disable-component-update --disable-sync --no-first-run --no-proxy-server --host-resolver-rules=\"MAP * ~NOTFOUND\"");
    const HRESULT hr=CreateCoreWebView2EnvironmentWithOptions(nullptr,profile.c_str(),options.Get(),
        Callback<ICoreWebView2CreateCoreWebView2EnvironmentCompletedHandler>(
            [](HRESULT result,ICoreWebView2Environment* value)->HRESULT{
                if(!IsWindow(window))return S_OK;
                if(FAILED(result)||!value){fatal(tr(L"无法启动 WebView2，请使用离线 HTML 版或检查 WebView2 运行时。",L"WebView2 could not start. Use the offline HTML version or check your WebView2 Runtime."));return S_OK;}
                env=value;
                if(FAILED(env->CreateCoreWebView2Controller(window,
                    Callback<ICoreWebView2CreateCoreWebView2ControllerCompletedHandler>(
                        [](HRESULT r,ICoreWebView2Controller* c)->HRESULT{
                            if(!IsWindow(window))return S_OK;
                            if(FAILED(r)||!c||FAILED(configure(c)))fatal(tr(L"无法初始化浏览窗口。可尝试离线 HTML 版。",L"Unable to initialize the viewer. Try the offline HTML version."));
                            return S_OK;
                        }).Get())))fatal(tr(L"无法创建预览窗口。",L"Unable to create the preview window."));
                return S_OK;
            }).Get());
    if(FAILED(hr))fatal(tr(L"未找到可用的 Microsoft Edge WebView2 运行时。可直接用浏览器打开 3D-Look.html。",L"Microsoft Edge WebView2 Runtime is unavailable. You can open 3D-Look.html in your browser."));
    MSG msg{};
    while(GetMessageW(&msg,nullptr,0,0)>0){TranslateMessage(&msg);DispatchMessageW(&msg);}
    OleUninitialize();
    return 0;
}

