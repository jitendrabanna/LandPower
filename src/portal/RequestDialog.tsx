import {useEffect,useRef} from 'react';
import type {ReactNode} from 'react';
import {usePublicText} from '../components/usePublicText.ts';
export function RequestDialog({title,onClose,children,className='',closeLabel}:{closeLabel?:string;title:string;onClose:()=>void;children:ReactNode;className?:string}){
 const t=usePublicText(),dialog=useRef<HTMLDialogElement>(null),close=useRef<HTMLButtonElement>(null);
 useEffect(()=>{const origin=document.activeElement as HTMLElement|null;dialog.current?.showModal();close.current?.focus();return()=>{if(origin?.isConnected)origin.focus();};},[]);
 return <dialog ref={dialog} className={'rw-dialog '+className} aria-label={title} onCancel={e=>{e.preventDefault();onClose();}}><header className="rw-dialog-header"><h2>{title}</h2><button ref={close} className="rw-close" aria-label={closeLabel??t('Close preview')} onClick={onClose}>×</button></header>{children}</dialog>;
}
