import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import RoomWorkspace from './RoomWorkspace'
import { roomAction, roomDashboard, type RoomListing } from './api'
import { emptyRoomData } from './model'

vi.mock('../router',()=>({Link:({to,children}:{to:string;children:ReactNode})=><a href={to}>{children}</a>,useSearchParams:()=>[new URLSearchParams(),vi.fn()]}))
vi.mock('../data',()=>({api:{block:vi.fn()},refresh:vi.fn(),useMarket:()=>({user:{id:'owner'}})}))
vi.mock('./api',()=>({roomAction:vi.fn(),roomDashboard:vi.fn(),roomSearch:vi.fn()}))
vi.mock('./RoomPresentation',()=>({areaName:()=>'Madhapur',roomPrice:()=>'₹6,000'}))
vi.mock('../dashboard/Details',()=>({ReportDialog:()=>null}))
vi.mock('../components/ui/Dialog',()=>({Dialog:({open,title,children}:{open:boolean;title:string;children:ReactNode})=>open?<div role="dialog" aria-label={title}>{children}</div>:null}))
afterEach(cleanup)
it('requires positive vacancies before submitting a filled listing for review',async()=>{
 const data=emptyRoomData()
 Object.assign(data.basic,{title:'Shared flat',vacancies:0})
 const room={id:'room-1',owner_id:'owner',status:'filled',data,views:3,requests:0} as RoomListing
 vi.mocked(roomDashboard).mockResolvedValue({listings:[room],received:[],sent:[],recent:[],saved:[],preferences:{}})
 vi.mocked(roomAction).mockResolvedValue('room-1')
 render(<QueryClientProvider client={new QueryClient()}><RoomWorkspace/></QueryClientProvider>)
 fireEvent.click(await screen.findByRole('button',{name:'Republish'}))
 const box=screen.getByRole('spinbutton')
 expect(box).toHaveAttribute('min','1')
 fireEvent.change(box,{target:{value:'0'}})
 expect(box).toBeInvalid()
 fireEvent.change(box,{target:{value:'2'}})
 fireEvent.click(screen.getByRole('button',{name:'Submit for review'}))
 expect(roomAction).toHaveBeenCalledWith('status',{id:'room-1',status:'published',vacancies:2})
})
