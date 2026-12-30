#ifndef UNICODE
#define UNICODE
#endif
#ifndef _UNICODE
#define _UNICODE
#endif
#undef _WIN32_WINNT
#define _WIN32_WINNT 0x0A00
#include <windows.h>
#include <commctrl.h>
#include <winhttp.h>
#include <bcrypt.h>
#include <strsafe.h>
#include <string.h>
#include "payload.h"

enum { PROGRESS=WM_APP+1, VERIFY, INSTALL, DONE };
static LONG cancelled;
static BOOL busy,installing;
static BOOL stopped(void){return InterlockedCompareExchange(&cancelled,0,0)!=0;}

// Verify the actual file under a read lock kept through CreateProcessW.
static BOOL verified(HANDLE file){
    BCRYPT_ALG_HANDLE alg=NULL;
    BCRYPT_HASH_HANDLE hash=NULL;
    BYTE buf[65536],digest[32];
    DWORD n,total=0;
    BOOL ok=FALSE;
    if(BCryptOpenAlgorithmProvider(&alg,BCRYPT_SHA256_ALGORITHM,NULL,0)<0)goto out;
    if(BCryptCreateHash(alg,&hash,NULL,0,NULL,0,0)<0)goto out;
    for(;;){
        if(stopped()||!ReadFile(file,buf,sizeof(buf),&n,NULL))goto out;
        if(!n)break;
        if(n>EXPECTED_BYTES-total||BCryptHashData(hash,buf,n,0)<0)goto out;
        total+=n;
    }
    ok=total==EXPECTED_BYTES && BCryptFinishHash(hash,digest,32,0)>=0 &&
        memcmp(digest,expected_hash,sizeof(digest))==0;
out:
    if(hash)BCryptDestroyHash(hash);
    if(alg)BCryptCloseAlgorithmProvider(alg,0);
    return ok;
}

static DWORD WINAPI download(LPVOID context){
    HWND hwnd=(HWND)context;
    WCHAR temp[MAX_PATH],dir[MAX_PATH],exe[MAX_PATH];
    DWORD nonce[4],status=0,len=sizeof(status),received=0,n,written,percent=0;
    BYTE buf[65536];
    BOOL madeDir=FALSE,madeFile=FALSE;
    HANDLE file=INVALID_HANDLE_VALUE;
    HINTERNET session=NULL,conn=NULL,req=NULL;
    PCWSTR error=L"Could not create a temporary file. Check free space and permissions.";
    DWORD pathLen=GetTempPathW(MAX_PATH,temp);
    if(!pathLen||pathLen>=MAX_PATH||BCryptGenRandom(NULL,(BYTE*)nonce,sizeof(nonce),BCRYPT_USE_SYSTEM_PREFERRED_RNG)<0)goto out;
    if(FAILED(StringCchPrintfW(dir,MAX_PATH,L"%lsCryon-%08lx%08lx%08lx%08lx",temp,nonce[0],nonce[1],nonce[2],nonce[3]))||
       FAILED(StringCchPrintfW(exe,MAX_PATH,L"%ls\\Setup.exe",dir))||!CreateDirectoryW(dir,NULL))goto out;
    madeDir=TRUE;
    file=CreateFileW(exe,GENERIC_WRITE,0,NULL,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,NULL);
    if(file==INVALID_HANDLE_VALUE)goto out;
    madeFile=TRUE;
    error=L"Could not download from GitHub. Check your connection and the public release.";
    session=WinHttpOpen(L"CryonClientSetup/" APP_VERSION,WINHTTP_ACCESS_TYPE_AUTOMATIC_PROXY,NULL,NULL,0);
    if(!session||!WinHttpSetTimeouts(session,12000,15000,20000,30000))goto out;
    conn=WinHttpConnect(session,L"github.com",INTERNET_DEFAULT_HTTPS_PORT,0);
    if(!conn)goto out;
    req=WinHttpOpenRequest(conn,L"GET",REQUEST_PATH,NULL,NULL,NULL,WINHTTP_FLAG_SECURE);
    DWORD policy=WINHTTP_OPTION_REDIRECT_POLICY_DISALLOW_HTTPS_TO_HTTP;
    if(!req||!WinHttpSetOption(req,WINHTTP_OPTION_REDIRECT_POLICY,&policy,sizeof(policy))||
       !WinHttpSendRequest(req,NULL,0,NULL,0,0,0)||!WinHttpReceiveResponse(req,NULL)||
       !WinHttpQueryHeaders(req,WINHTTP_QUERY_STATUS_CODE|WINHTTP_QUERY_FLAG_NUMBER,NULL,&status,&len,NULL)||
       status!=200)goto out;
    while(!stopped()){
        if(!WinHttpReadData(req,buf,sizeof(buf),&n))goto out;
        if(!n)break;
        if(n>EXPECTED_BYTES-received){error=L"Unexpected file size. Installation stopped.";goto out;}
        if(!WriteFile(file,buf,n,&written,NULL)||written!=n){error=L"Could not save the download. Check available disk space.";goto out;}
        received+=n;
        DWORD next=(DWORD)((ULONGLONG)received*100/EXPECTED_BYTES);
        if(next!=percent){percent=next;PostMessageW(hwnd,PROGRESS,percent,received);}
    }
    if(stopped()||received!=EXPECTED_BYTES)goto out;
    CloseHandle(file);
    file=CreateFileW(exe,GENERIC_READ,FILE_SHARE_READ,NULL,OPEN_EXISTING,FILE_FLAG_OPEN_REPARSE_POINT,NULL);
    PostMessageW(hwnd,VERIFY,0,0);
    error=L"Installer verification failed. Nothing was run. Download the latest setup from GitHub.";
    if(file==INVALID_HANDLE_VALUE||!verified(file))goto out;
    // The dialog accepts cancellation until the exact handoff to the installer.
    if(!SendMessageW(hwnd,INSTALL,0,0))goto out;
    STARTUPINFOW si={0};si.cb=sizeof(si);
    PROCESS_INFORMATION pi={0};
    error=L"Windows could not start the verified installer.";
    if(!CreateProcessW(exe,NULL,NULL,NULL,FALSE,0,NULL,dir,&si,&pi))goto out;
    CloseHandle(file);file=INVALID_HANDLE_VALUE;
    CloseHandle(pi.hThread);
    WaitForSingleObject(pi.hProcess,INFINITE);
    DWORD code=1;GetExitCodeProcess(pi.hProcess,&code);CloseHandle(pi.hProcess);
    error=code?L"Setup was cancelled or did not finish.":NULL;
out:
    if(req)WinHttpCloseHandle(req);
    if(conn)WinHttpCloseHandle(conn);
    if(session)WinHttpCloseHandle(session);
    if(file!=INVALID_HANDLE_VALUE)CloseHandle(file);
    if(madeFile)DeleteFileW(exe);
    if(madeDir)RemoveDirectoryW(dir);
    PostMessageW(hwnd,DONE,0,(LPARAM)error);
    return 0;
}

static void start(HWND h){
    busy=TRUE;installing=FALSE;InterlockedExchange(&cancelled,0);
    SendDlgItemMessageW(h,105,PBM_SETPOS,0,0);
    SetDlgItemTextW(h,104,L"Connecting to GitHub...");
    SetDlgItemTextW(h,106,L"Downloading the Windows x64 installer");
    EnableWindow(GetDlgItem(h,IDCANCEL),TRUE);
    HANDLE t=CreateThread(NULL,0,download,h,0,NULL);
    if(t)CloseHandle(t);else PostMessageW(h,DONE,0,(LPARAM)L"Could not start download.");
}
static INT_PTR CALLBACK dialog(HWND h,UINT msg,WPARAM w,LPARAM l){
    WCHAR line[160];
    switch(msg){
    case WM_INITDIALOG:
        SendMessageW(h,WM_SETICON,ICON_BIG,(LPARAM)LoadIconW(GetModuleHandleW(NULL),MAKEINTRESOURCEW(1)));
        SetDlgItemTextW(h,103,L"CRYON CLIENT   " APP_VERSION);
        start(h);return TRUE;
    case WM_COMMAND:
        if(LOWORD(w)!=IDCANCEL)return FALSE;
        // fall through
    case WM_CLOSE:
        if(busy&&!installing){
            InterlockedExchange(&cancelled,1);
            EnableWindow(GetDlgItem(h,IDCANCEL),FALSE);
            SetDlgItemTextW(h,104,L"Cancelling download...");
        }
        return TRUE;
    case PROGRESS:
        if(stopped())return TRUE;
        SendDlgItemMessageW(h,105,PBM_SETPOS,w,0);
        StringCchPrintfW(line,160,L"Downloading from GitHub   %u%%",(unsigned)w);
        SetDlgItemTextW(h,104,line);
        StringCchPrintfW(line,160,L"%.1f MB of %.1f MB",l/1000000.0,EXPECTED_BYTES/1000000.0);
        SetDlgItemTextW(h,106,line);return TRUE;
    case VERIFY:
        SetDlgItemTextW(h,104,L"Verifying SHA-256...");return TRUE;
    case INSTALL:
        if(stopped())return FALSE;
        installing=TRUE;ShowWindow(h,SW_HIDE);
        SetWindowLongPtrW(h,DWLP_MSGRESULT,1);return TRUE;
    case DONE:
        busy=FALSE;
        if(stopped()||!l){EndDialog(h,stopped()?1:0);return TRUE;}
        ShowWindow(h,SW_SHOW);
        if(MessageBoxW(h,(LPCWSTR)l,L"CRYON CLIENT",MB_RETRYCANCEL|MB_ICONWARNING)==IDRETRY)start(h);
        else EndDialog(h,1);
        return TRUE;
    }
    return FALSE;
}
int WINAPI wWinMain(HINSTANCE instance,HINSTANCE prev,PWSTR cmd,int show){
    (void)prev;(void)cmd;(void)show;
    INITCOMMONCONTROLSEX ic={sizeof(ic),ICC_PROGRESS_CLASS};
    if(!InitCommonControlsEx(&ic))return 1;
    return (int)DialogBoxParamW(instance,MAKEINTRESOURCEW(101),NULL,dialog,0);
}
