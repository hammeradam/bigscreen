using System.Net;
using System.Text;
using System.Text.Json;
using CineSphere.Direct.Host;
using CineSphere.Direct.Remote;

static class ShowReminderCases
{
    private sealed class Handler : HttpMessageHandler
    {
        public List<HttpRequestMessage> Requests = new();
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken token)
        {
            Requests.Add(request);
            var body = request.RequestUri!.AbsolutePath == "/v1/households" ? "{\"token\":\"" + new string('a',64) + "\"}" : "{\"items\":[],\"outcomes\":[{\"seriesId\":10,\"status\":\"conflict\",\"clientRevision\":3}]}";
            return Task.FromResult(new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8,"application/json") });
        }
    }
    public static async Task Run(Action<bool,string> check)
    {
        var valid = new RemoteCommand { Type="show", Action="follow", TitleType="tv", TitleId=10 };
        RemoteProtocol.ValidateCommand(valid,"app",new HashSet<string>());
        check(valid.Action=="follow" && valid.TitleId==10,"phone follow command preserves validated target");
        var watched = new RemoteCommand { Type="show", Action="watched", TitleType="tv", TitleId=10, Season=1, Episode=2 };
        RemoteProtocol.ValidateCommand(watched,"app",new HashSet<string>());
        check(watched.Season==1 && watched.Episode==2,"phone watched command preserves validated episode");
        bool providerRefused=false;
        try { RemoteProtocol.ValidateCommand(valid,"provider",new HashSet<string>()); } catch(RemoteRequestError) { providerRefused=true; }
        check(providerRefused,"phone follow requests cannot run in provider mode");
        var directory=Path.Combine(Path.GetTempPath(),"show-reminders-"+Guid.NewGuid());Directory.CreateDirectory(directory);
        try
        {
            var handler=new Handler();
            using(var service=new ShowReminderService(directory,handler))
            {
                var connected=await service.Route("/tv/reminders/connect",JsonSerializer.SerializeToElement(new {origin="https://reminders.example",timezone="UTC"}));
                check(!JsonSerializer.Serialize(connected).Contains(new string('a',64)),"household credential never enters WebView response");
                var synced = JsonSerializer.SerializeToElement(await service.Route("/tv/reminders/sync",JsonSerializer.SerializeToElement(new {follows=Array.Empty<object>()})));
                check(synced.GetProperty("outcomes")[0].GetProperty("status").GetString()=="conflict","native proxy preserves additive per-item sync outcomes");
                check(handler.Requests[1].Headers.Authorization?.Parameter==new string('a',64),"native proxy injects stored credential");
                check(File.Exists(Path.Combine(directory,"show-reminders.json")),"credential persists privately across host restart");
            }
            using(var restored=new ShowReminderService(directory,new Handler()))
            {
                var status=JsonSerializer.SerializeToElement(await restored.Route("/tv/reminders/status",default));
                check(status.GetProperty("configured").GetBoolean(),"reminder connection restores on restart");
                await restored.Route("/tv/reminders/disconnect",default);
                check(!File.Exists(Path.Combine(directory,"show-reminders.json")),"disconnect removes local credential");
            }
            using(var service=new ShowReminderService(directory,new Handler()))
            {
                bool refused=false;
                try{await service.Route("/tv/reminders/connect",JsonSerializer.SerializeToElement(new {origin="http://insecure.example",timezone="UTC"}));}catch(ArgumentException){refused=true;}
                check(refused,"reminder enrollment requires HTTPS");
            }
        }
        finally{Directory.Delete(directory,true);}
    }
}
