import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import ReadingForm from './ReadingForm.jsx';
import { slots, today } from './api.js';
import { validateReading } from './validation.js';
let existing;
beforeEach(() => {
  existing = [];
  vi.stubGlobal('fetch',vi.fn(async (_url,options) => options?.method ? { ok:true,status:201,json:async()=>({ reading:{ id:'saved' } }) } : { ok:true,status:200,json:async()=>({ readings:existing }) }));
});
afterEach(() => { cleanup();vi.unstubAllGlobals(); });
async function open(reading = null) {
  const onSave = vi.fn(); render(<ReadingForm reading={reading} onClose={vi.fn()} onSave={onSave}/>);
  await waitFor(()=>expect(screen.getByRole('button',{name:'Save reading'})).toBeEnabled());
  return onSave;
}
it('missing glucose shows the mandatory error and does not send a write',async()=>{
  await open(); fireEvent.click(screen.getByRole('button',{name:'Save reading'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Please enter a glucose value.');
  expect(fetch.mock.calls.filter(([,options])=>options?.method)).toHaveLength(0);
});
it.each(['39','601','100.5','abc'])('rejects invalid value %s on the frontend',async(value)=>{
  await open();fireEvent.change(screen.getByLabelText('Glucose (mg/dl)'),{target:{value}});
  fireEvent.click(screen.getByRole('button',{name:'Save reading'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Value must be between 40 and 600 mg/dl.');
});
it.each(['40','600'])('accepts boundary value %s and sends a numeric payload',async(value)=>{
  const onSave = await open(); fireEvent.change(screen.getByLabelText('Glucose (mg/dl)'),{target:{value}});
  fireEvent.click(screen.getByRole('button',{name:'Save reading'}));await waitFor(()=>expect(onSave).toHaveBeenCalledOnce());
  const write = fetch.mock.calls.find(([,options])=>options?.method==='POST'); expect(JSON.parse(write[1].body).value).toBe(Number(value));
});
it('shows duplicate-slot validation before sending a write',async()=>{
  existing=[{id:'one',date:today(),slot:'after_lunch',value:100}];await open();
  fireEvent.change(screen.getByLabelText('Glucose (mg/dl)'),{target:{value:'100'}});
  fireEvent.change(screen.getByLabelText('Time slot'),{target:{value:'after_lunch'}});
  fireEvent.click(screen.getByRole('button',{name:'Save reading'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('You already have an After lunch reading for this date.');
});
it('enforces maximum four and permits editing a reading in its existing slot',async()=>{
  existing=Object.keys(slots).map((slot,i)=>({id:String(i),date:today(),slot,value:100}));await open();
  fireEvent.change(screen.getByLabelText('Glucose (mg/dl)'),{target:{value:'100'}});
  fireEvent.click(screen.getByRole('button',{name:'Save reading'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('You can add only 4 readings per day.');
  cleanup();const onSave=await open(existing[0]);fireEvent.click(screen.getByRole('button',{name:'Save reading'}));
  await waitFor(()=>expect(onSave).toHaveBeenCalledOnce());
  expect(fetch.mock.calls.some(([,options])=>options?.method==='PUT')).toBe(true);
});
it('rejects future dates and surfaces backend conflicts after a concurrent write',async()=>{
  await open();fireEvent.change(screen.getByLabelText('Glucose (mg/dl)'),{target:{value:'100'}});
  fireEvent.change(screen.getByLabelText('Date',{exact:true}),{target:{value:'2999-01-01'}});
  fireEvent.click(screen.getByRole('button',{name:'Save reading'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Date cannot be in the future.');
  fireEvent.change(screen.getByLabelText('Date',{exact:true}),{target:{value:today()}});
  await waitFor(()=>expect(screen.getByRole('button',{name:'Save reading'})).toBeEnabled());
  fetch.mockResolvedValueOnce({ok:false,status:409,json:async()=>({error:'You can add only 4 readings per day.'})});
  fireEvent.click(screen.getByRole('button',{name:'Save reading'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('You can add only 4 readings per day.');
});
it('validates invalid calendar dates, unknown slots and duplicate edits',()=>{
  const data={value:'100',date:'2025-02-28',slot:'morning'};
  expect(validateReading({...data,date:'2025-02-30'})).toBe('Please enter a valid date.');
  expect(validateReading({...data,slot:'invalid'})).toBe('Please select a valid time slot.');
  expect(validateReading(data,[{...data,id:'one'},{...data,id:'two',slot:'after_lunch'}],'two')).toContain('already have');
});
