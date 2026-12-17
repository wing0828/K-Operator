// Windows only. A dedicated, one-message helper. No clipboard, global keystrokes,
// message history, database, account tokens, or client protocol access.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;

internal static class TalkWindow {
    [DllImport("user32.dll")] static extern bool EnumWindows(Visit callback, IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr w, Visit callback, IntPtr data);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr w);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr w);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr w);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr w, int how);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr w);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr w, uint flag);
    [DllImport("user32.dll")] static extern IntPtr GetParent(IntPtr w);
    [DllImport("user32.dll")] static extern int GetWindowThreadProcessId(IntPtr w, out int pid);
    [DllImport("user32.dll")] static extern int GetWindowLongW(IntPtr w, int key);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr w, StringBuilder s, int n);
    [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr w, StringBuilder s, int n);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="SendMessageTimeoutW",ExactSpelling=true)]
    static extern IntPtr Message(IntPtr w, uint kind, IntPtr len, IntPtr value, uint flags, uint timeout, out IntPtr result);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="SendMessageTimeoutW",ExactSpelling=true)]
    static extern IntPtr Read(IntPtr w, uint kind, IntPtr len, StringBuilder value, uint flags, uint timeout, out IntPtr result);
    [DllImport("user32.dll",CharSet=CharSet.Unicode,EntryPoint="SendMessageTimeoutW",ExactSpelling=true)]
    static extern IntPtr Write(IntPtr w, uint kind, IntPtr len, string value, uint flags, uint timeout, out IntPtr result);
    [DllImport("user32.dll",ExactSpelling=true)] static extern bool PostMessageW(IntPtr w,uint msg,IntPtr key,IntPtr code);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern bool GetLastInputInfo(ref LastInput data);
    [StructLayout(LayoutKind.Sequential)] struct LastInput { public uint size,time; }
    delegate bool Visit(IntPtr h, IntPtr data);
    static readonly IntPtr Zero=IntPtr.Zero;
    static readonly JavaScriptSerializer Json=new JavaScriptSerializer();
    static readonly HashSet<int> Pids=new HashSet<int>();
    static uint lastInput;
    static long deadline;

    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct FileInfoTrust { public uint size; public string path; public IntPtr handle,subject; }
    [StructLayout(LayoutKind.Sequential)]
    struct Trust { public uint size; public IntPtr policy,sip; public uint ui,revocation,choice; public IntPtr file;
        public uint action; public IntPtr state,url; public uint flags,context; }
    [DllImport("wintrust.dll",ExactSpelling=true)]
    static extern int WinVerifyTrust(IntPtr owner,ref Guid type,ref Trust data);
    static bool Official(string path) {
        if(!String.Equals(Path.GetFileName(path),"KakaoTalk.exe",StringComparison.OrdinalIgnoreCase))return false;
        var info=new FileInfoTrust{size=(uint)Marshal.SizeOf(typeof(FileInfoTrust)),path=path};
        IntPtr p=Marshal.AllocHGlobal((int)info.size);
        Marshal.StructureToPtr(info,p,false);
        try {
            var guid=new Guid("00AAC56B-CD44-11D0-8CC2-00C04FC295EE");
            var data=new Trust{size=(uint)Marshal.SizeOf(typeof(Trust)),ui=2,choice=1,file=p,flags=0x1000};
            if(WinVerifyTrust(new IntPtr(-1),ref guid,ref data)!=0)return false;
            using(var cert=new X509Certificate2(X509Certificate.CreateFromSignedFile(path))) {
                return String.Equals(cert.GetNameInfo(X509NameType.SimpleName,false),"Kakao Corp.",StringComparison.OrdinalIgnoreCase);
            }
        } finally {Marshal.DestroyStructure(p,typeof(FileInfoTrust));Marshal.FreeHGlobal(p);}
    }
    static void Require(bool ok,string code) {if(!ok)throw new InvalidOperationException(code);}
    static int Pid(IntPtr w) {int p;GetWindowThreadProcessId(w,out p);return p;}
    static string Title(IntPtr w) {var s=new StringBuilder(512);GetWindowText(w,s,s.Capacity);return s.ToString().Normalize();}
    static string Kind(IntPtr w) {var s=new StringBuilder(128);GetClassName(w,s,s.Capacity);return s.ToString();}
    static List<IntPtr> Windows(IntPtr parent) {
        var list=new List<IntPtr>();
        Visit add=(h,unused)=>{if(Pids.Contains(Pid(h)))list.Add(h);return true;};
        if(parent==Zero)EnumWindows(add,Zero);else EnumChildWindows(parent,add,Zero);
        return list;
    }
    static bool Rich(IntPtr w) {
        return Regex.IsMatch(Kind(w),@"^RichEdit(?:20W|50W|60W|D2DPT)$",RegexOptions.IgnoreCase)
            && IsWindowEnabled(w)&&IsWindowVisible(w)&&(GetWindowLongW(w,-16)&0x820)==0;
    }
    static string Value(IntPtr w) {
        IntPtr size;
        Require(Message(w,14,Zero,Zero,34,700,out size)!=Zero&&size.ToInt64()>=0&&size.ToInt64()<4096,"draft");
        var s=new StringBuilder(4097);IntPtr result;
        Require(Read(w,13,(IntPtr)s.Capacity,s,34,700,out result)!=Zero&&result.ToInt64()==s.Length,"read");
        Require(size==Zero||result!=Zero,"read");
        return s.ToString().Replace("\r\n","\n").Replace("\r","\n");
    }
    static void Put(IntPtr w,string s) {
        IntPtr result;
        Require(Write(w,12,Zero,s,34,900,out result)!=Zero&&result!=Zero,"write");
        Require(Value(w)==s,"write");
    }
    static uint InputTime() {
        var data=new LastInput{size=8};
        Require(GetLastInputInfo(ref data),"interrupted");return data.time;
    }
    static void Check(IntPtr w) {
        Require(Pids.Contains(Pid(w))&&IsWindowEnabled(w)&&GetForegroundWindow()==w,"focus");
        Require(InputTime()==lastInput&&(GetAsyncKeyState(16)&0x8000)==0&&(GetAsyncKeyState(17)&0x8000)==0
            &&(GetAsyncKeyState(18)&0x8000)==0,"interrupted");
        Require(DateTime.UtcNow.Ticks<deadline,"expired");
    }
    static void Activate(IntPtr w) {
        if(IsIconic(w))ShowWindowAsync(w,9);
        SetForegroundWindow(w);
        for(int i=0;i<12&&GetForegroundWindow()!=w;i++)Thread.Sleep(30);
        Check(w);
    }
    static void Enter(IntPtr w) {
        Require(PostMessageW(w,0x100,(IntPtr)13,(IntPtr)0x001c0001),"unknown");
        PostMessageW(w,0x101,(IntPtr)13,(IntPtr)unchecked((int)0xc01c0001));
    }
    static IntPtr SearchBox(IntPtr w) {
        // Use the chat-list pane identified by KakaoTalk. A friend search or
        // a conversation input must never receive the room-search command.
        var children=Windows(w);
        var boxes=children.Where(h=>Kind(h)=="Edit"&&Pid(h)==Pid(w)&&IsWindowEnabled(h)&&(GetWindowLongW(h,-16)&0x820)==0)
            .Where(h=>Kind(GetParent(h)).StartsWith("EVA_")).ToList();
        var matches=boxes.Where(h=>Title(GetParent(h)).StartsWith("ChatRoomListView",StringComparison.OrdinalIgnoreCase)).ToList();
        if(matches.Count==0)matches=boxes.Where(h=>children.Any(c=>GetParent(c)==GetParent(h)&&
            Kind(c).StartsWith("EVA_")&&Title(c).StartsWith("ChatRoomListCtrl",StringComparison.OrdinalIgnoreCase))).ToList();
        Require(matches.Count==1,"search");return matches[0];
    }
    static IntPtr[] Rooms(string title) {
        return Windows(Zero).Where(h=>IsWindowVisible(h)&&Title(h)==title).ToArray();
    }
    static IntPtr Locate(string room) {
        var matches=Rooms(room);
        if(matches.Length==0) {
            var main=Windows(Zero).Where(h=>IsWindowVisible(h)&&(Title(h)=="카카오톡"||Title(h)=="KakaoTalk")).ToArray();
            Require(main.Length==1,"search");
            var w=main[0];
            Activate(w);
            IntPtr edit=SearchBox(w);
            Require(Value(edit)=="","searchBusy");
            Check(w);Put(edit,room);
            Thread.Sleep(750);
            Check(w);
            Require(SearchBox(w)==edit&&Value(edit)==room,"search");
            Enter(edit);
            for(int i=0;i<26;i++){
                Thread.Sleep(100);
                matches=Rooms(room);
                if(matches.Length!=0)break;
            }
            if(InputTime()==lastInput&&Pids.Contains(Pid(edit))&&GetAncestor(edit,2)==w&&Kind(edit)=="Edit"&&Value(edit)==room)Put(edit,"");
        }
        Require(matches.Length==1,matches.Length>1?"duplicate":"missing");
        return matches[0];
    }

    static IntPtr Editor(IntPtr w,string room) {
        Require(Pids.Contains(Pid(w))&&Title(w)==room&&IsWindowVisible(w)&&IsWindowEnabled(w),"changed");
        var fields=Windows(w).Where(h=>GetAncestor(h,2)==w&&Pid(h)==Pid(w)&&Rich(h)).ToArray();
        Require(fields.Length==1,"editor");return fields[0];
    }
    static string Identity(IntPtr w,IntPtr e) {
        return Pid(w)+":"+Process.GetProcessById(Pid(w)).StartTime.ToUniversalTime().Ticks+":"+w.ToInt64()+":"+e.ToInt64();
    }
    public sealed class Request {
        public string room {get;set;}
        public string text {get;set;}
        public long expires {get;set;}
    }
    static object Run(Request req) {
        Require(req!=null&&!String.IsNullOrWhiteSpace(req.room)&&req.room.Length<=80&&req.room==req.room.Trim()&&
            !req.room.Any(Char.IsControl)&&req.room!="카카오톡"&&!String.Equals(req.room,"KakaoTalk",StringComparison.OrdinalIgnoreCase)&&
            !String.IsNullOrWhiteSpace(req.text)&&req.text.Length<=1000&&!req.text.Any(c=>Char.IsControl(c)&&c!='\n')&&
            !Regex.IsMatch(req.room+req.text,@"[\u202a-\u202e\u2066-\u2069]"),"invalid");
        var room=req.room.Normalize();
        lastInput=InputTime();
        deadline=new DateTime(1970,1,1,0,0,0,DateTimeKind.Utc).AddMilliseconds(req.expires).Ticks;
        Require(deadline>DateTime.UtcNow.Ticks&&deadline<=DateTime.UtcNow.AddSeconds(13).Ticks,"expired");
        foreach(var item in Process.GetProcessesByName("KakaoTalk"))using(item) {
            try {if(Official(item.MainModule.FileName))Pids.Add(item.Id);} catch(Exception){continue;}
        }
        Require(Pids.Count>0,"offline");
        var win=Locate(room);
        var edit=Editor(win,room);
        var id=Identity(win,edit);
        Activate(win);
        Require(Rooms(room).Length==1&&Editor(win,room)==edit&&Identity(win,edit)==id,"changed");
        Require(Value(edit)=="","draft");
        Check(win);
        Put(edit,req.text);
        // No keystroke unless the original room and the complete message still agree.
        Thread.Sleep(80);
        Require(Rooms(room).Length==1&&Editor(win,room)==edit&&Identity(win,edit)==id&&Value(edit)==req.text,"changed");
        Check(win);Enter(edit);
        Thread.Sleep(360);
        return new{ok=true,cleared=Editor(win,room)==edit&&Value(edit)==""};
    }
    static int Main() {
        Console.InputEncoding=new UTF8Encoding(false);
        Console.OutputEncoding=new UTF8Encoding(false);
        try {
            string input=Console.In.ReadToEnd();
            Require(input.Length<10000,"invalid");
            Console.WriteLine(Json.Serialize(Run(Json.Deserialize<Request>(input))));
        } catch(InvalidOperationException e){Console.WriteLine(Json.Serialize(new{ok=false,error=Regex.IsMatch(e.Message,"^[a-zA-Z]+$")?e.Message:"unexpected"}));}
          catch(Exception){Console.WriteLine("{\"ok\":false,\"error\":\"unexpected\"}");}
        return 0;
    }
}
