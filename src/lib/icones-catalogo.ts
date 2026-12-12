/**
 * Ícones disponíveis para categorias e subcategorias do catálogo. O banco
 * guarda só o nome (ex.: "Zap"); a lista é fechada para não carregar o pacote
 * inteiro do lucide no navegador. Para oferecer um ícone novo, acrescente-o aqui.
 */
import {
	ArrowLeftRight, Armchair, Bath, Building2, CalendarCheck, Camera, ClipboardList,
	Droplets, Fan, FileCheck, FireExtinguisher, Hammer, Handshake, KeyRound, Lightbulb, Lock,
	Megaphone, MonitorPlay, Package, PackageOpen, PaintRoller, Phone, Plug, Printer, Projector,
	Recycle, Refrigerator, ShieldCheck, Snowflake, Speaker, SprayCan, Tag, ThermometerSun, Trash2,
	Truck, UserCog, Warehouse, Wifi, Wrench, Zap, type LucideIcon,
} from 'lucide-react';

export const ICONES_CATALOGO: Record<string, LucideIcon> = {
	Wrench, Zap, Plug, Lightbulb, Droplets, Bath, Snowflake, Fan, ThermometerSun, Refrigerator,
	Hammer, PaintRoller, Armchair, Building2, KeyRound, Lock, ShieldCheck, FireExtinguisher,
	SprayCan, Trash2, Recycle, Warehouse, Package, PackageOpen, Truck, ArrowLeftRight,
	Handshake, FileCheck, ClipboardList, Tag, Megaphone, UserCog, Projector, MonitorPlay, Speaker,
	Camera, CalendarCheck, Printer, Phone, Wifi,
};

/** Ícone pelo nome salvo no banco; desconhecido/vazio cai na chave inglesa. */
export function iconeCatalogo(nome?: string | null): LucideIcon {
	return (nome && ICONES_CATALOGO[nome]) || Wrench;
}
