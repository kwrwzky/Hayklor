package com.hayclor.os;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

/** One reminder per kind for this window and a separate repeating successor.
 * Keep the due time as the source of truth. Recurrence is anchored to the
 * original due time even when Android delivers an alarm late. */
public class ReminderReceiver extends BroadcastReceiver {
    private static final int IMMUTABLE_UPDATE = 0x0c000000;
    private static final String CHANNEL = "cycle";
    private static final long DAY = 86400000L;

    private static SharedPreferences store(Context ctx, int id) {
        return ctx.getSharedPreferences("hayklor.alert." + id, Context.MODE_PRIVATE);
    }
    private static PendingIntent pending(Context ctx, int id) {
        Intent i = new Intent(ctx, ReminderReceiver.class);
        i.setAction("com.hayclor.os.REMINDER." + id);
        i.putExtra("id", id);
        return PendingIntent.getBroadcast(ctx, id, i, IMMUTABLE_UPDATE);
    }
    private static void arm(Context ctx, int id, long at) {
        AlarmManager m = (AlarmManager)ctx.getSystemService(Context.ALARM_SERVICE);
        m.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pending(ctx, id));
    }
    public static void schedule(Context ctx, int id, long at, String title, String body) {
        store(ctx,id).edit().putLong("at",at).putLong("first",at).putString("title",title).putString("body",body).apply();
        arm(ctx,id,at);
    }
    public static void cancel(Context ctx, int id) {
        store(ctx,id).edit().clear().apply();
        AlarmManager m = (AlarmManager)ctx.getSystemService(Context.ALARM_SERVICE);
        m.cancel(pending(ctx,id));
    }
    private static void check(Context ctx, int id, boolean fire) {
        try {
            SharedPreferences s=store(ctx,id);
            long at=s.getLong("at",0);
            if(at<=0) return;
            long now=System.currentTimeMillis();
            if(now<at) { arm(ctx,id,at); return; }
            long late=now-at;
            String title=s.getString("title","Hayklor");
            String body=s.getString("body","");
            if(id>=4901) {
                long every=id==4902 ? DAY : 2*DAY;
                long next=now+(every-late%every);
                s.edit().putLong("at",next).apply();
                arm(ctx,id,next);
            } else s.edit().clear().apply();
            if(fire && late<3600000L) {
                if(id==4901)body=cycleBody(s,at,body);
                if(body!=null)display(ctx,id,title,body);
            }
        } catch (Throwable ignored) { }
    }
    // A newline after the translated message introduces one binary string per
    // rotation group, starting with the next cycle. Never alert on rest-only days.
    private static String cycleBody(SharedPreferences s,long at,String body) {
        String[] rows=body.split("\n");
        if(rows.length==1)return rows[0];
        long index=(at-s.getLong("first",at))/(2*DAY);
        for(int i=1;i<rows.length;i++){
            String mask=rows[i];
            if(mask.charAt((int)(index%mask.length()))=='1')return rows[0];
        }
        return null;
    }
    @Override public void onReceive(Context ctx, Intent intent) {
        int id=intent.getIntExtra("id",0);
        if(id!=0) { check(ctx,id,true); return; }
        // Only the system and this app can reach this non-exported receiver.
        check(ctx,4801,false); check(ctx,4802,false); check(ctx,4803,false);
        check(ctx,4901,false); check(ctx,4902,false); check(ctx,4903,false);
    }
    private static void display(Context ctx,int id,String title,String body) throws Exception {
        NotificationManager nm=(NotificationManager)ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        Notification.Builder b;
        if(Build.VERSION.SDK_INT>=26) {
            Class<?> cls=Class.forName("android.app.NotificationChannel");
            Object channel=cls.getConstructor(String.class,CharSequence.class,int.class).newInstance(CHANNEL,title,3);
            NotificationManager.class.getMethod("createNotificationChannel",cls).invoke(nm,channel);
            b=Notification.Builder.class.getConstructor(Context.class,String.class).newInstance(ctx,CHANNEL);
        } else b=new Notification.Builder(ctx).setPriority(Notification.PRIORITY_DEFAULT).setDefaults(Notification.DEFAULT_ALL);
        Intent open=new Intent(ctx,MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi=PendingIntent.getActivity(ctx,id,open,IMMUTABLE_UPDATE);
        b.setSmallIcon(R.drawable.ic_stat).setContentTitle(title).setContentText(body)
         .setStyle(new Notification.BigTextStyle().bigText(body)).setContentIntent(pi)
         .setColor(0xFFE9C46A).setAutoCancel(true);
        nm.notify(id,b.build());
    }
}
