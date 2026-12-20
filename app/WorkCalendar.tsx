'use client'
import FullCalendar from '@fullcalendar/react'
import dayGridPlugin from '@fullcalendar/daygrid'
import vi from '@fullcalendar/core/locales/vi'
export default function WorkCalendar({events,open,start}:{events:{id:string;title:string;date:string}[];open:(id:string)=>void;start:string}){
 return <FullCalendar plugins={[dayGridPlugin]} locale={vi} firstDay={1} initialDate={start} initialView="dayGridWeek" height="auto" headerToolbar={{left:'prev,next today',center:'title',right:'dayGridWeek,dayGridMonth'}} events={events} eventClick={e=>open(e.event.id)} eventInteractive dayMaxEvents={5}/>
}
