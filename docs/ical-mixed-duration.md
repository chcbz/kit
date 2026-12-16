# Why P1DT1H can end an hour before or after PT25H

A calendar event starts at 10:00 in Paris. When should it end if its duration is one day and one hour?

[RFC 5545 §3.3.6](https://www.rfc-editor.org/rfc/rfc5545.html#section-3.3.6) says to apply the day first. Across the two 2025 clock changes, the calendar step consumes either 23 or 25 elapsed hours. Adding one elapsed hour then gives **11:00 the next morning** in both cases.

| Start date | Calendar day, then one hour | Fixed 25 hours | Elapsed for the calendar calculation |
| --- | --- | --- | --- |
| March 29 | March 30 11:00 CEST | March 30 12:00 CEST | 24 hours |
| October 25 | October 26 11:00 CET | October 26 10:00 CET | 26 hours |

[Try both examples in the local calculator](https://kit.chcbz.net/tools/ical-nominal-duration-dst-readback/#day-then-hour). The buttons fill synthetic data. No calendar export is needed.

## A Java round-trip check

Here is how to check whether a parsed value still distinguishes the two inputs. With Java 17 and `org.mnode.ical4j:ical4j:4.5.0` on the classpath, run this as Day.java:

```java
import java.time.*;
import net.fortuna.ical4j.model.property.Duration;
class Day{
 public static void main(String[] args){
  for(String date: new String[]{"2025-03-29","2025-10-25"}){
   var start=LocalDate.parse(date).atTime(10,0).atZone(ZoneId.of("Europe/Paris"));
   for(String s: new String[]{"P1D","PT24H","P1DT1H","PT25H"}){
    var d=new Duration(s).getDuration();
    System.out.println(s+" "+d.getClass().getSimpleName()+" "+start.plus(d));
   }
   System.out.println("calendar then hour "+start.plusDays(1).plusHours(1));
  }
 }
}
```

In this test, P1D returned a Period, but P1DT1H and PT25H both returned a Duration. Adding either Duration to the start gave noon in March and 10:00 in October. Only the explicit day-then-hour expression gave 11:00 for both. This tests the property accessor and Java addition, not the behavior of every event API or calendar client.

Keep the original units until you know the start date and zone. The local target of the day step is unambiguous in these two examples. In a gap or fold the calculator deliberately avoids choosing a single offset; check the receiving system's policy.
