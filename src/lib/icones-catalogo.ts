/**
 * Ícones disponíveis para categorias e subcategorias do catálogo. O banco
 * guarda só o nome (ex.: "Zap"); a lista é fechada para não carregar o pacote
 * inteiro do lucide no navegador. Para oferecer um ícone novo, acrescente-o
 * num grupo abaixo, com um rótulo em português (é o que a busca do seletor usa).
 *
 * Nunca renomeie nem remova um nome já usado: as categorias salvas apontam
 * para ele (um nome desconhecido cai na chave inglesa).
 */
import {
	Accessibility, AirVent, AlarmClock, Antenna, Archive, ArrowLeftRight, Armchair, Bath, BatteryCharging,
	Bell, BellRing, Bike, Blinds, Bolt, Boxes, BrickWall, Brush, Bug, Building2, Cable, CalendarCheck,
	Camera, Car, Cctv, CircuitBoard, ClipboardList, CloudRain, Coffee, Cog, Construction, Container,
	CookingPot, DoorClosed, DoorOpen, Drill, Droplet, Droplets, Fan, Fence, FileCheck, FireExtinguisher,
	Flame, Flower, Forklift, Gauge, GlassWater, Grid3x3, Hammer, Handshake, HardHat, HeartPulse, Heater,
	Key, KeyRound, Lamp, LampCeiling, LampDesk, Laptop, Layers, Leaf, LifeBuoy, Lightbulb, Lock,
	LockKeyhole, Mailbox, Megaphone, Microwave, Monitor, MonitorPlay, Package, PackageOpen, Paintbrush,
	PaintRoller, PencilRuler, Phone, Pickaxe, Plug, PlugZap, Power, Presentation, Printer, Projector,
	Rat, Recycle, Refrigerator, Router, Ruler, Scissors, ShieldAlert, ShieldCheck, Shovel, ShowerHead,
	Signpost, SignpostBig, Siren, Snowflake, Sofa, Sparkles, Speaker, SprayCan, Sprout, SquareParking,
	Sun, Table2, Tag, Thermometer, ThermometerSnowflake, ThermometerSun, Toilet, TrafficCone, Trash2,
	Trees, TriangleAlert, Truck, Tv, Umbrella, UserCog, UtensilsCrossed, Vault, Warehouse,
	WashingMachine, Waves, Webcam, Wifi, Wind, Wrench, Zap, type LucideIcon,
} from 'lucide-react';

export interface IconeOpcao {
	nome: string;
	rotulo: string;
	Icone: LucideIcon;
}

export interface GrupoIcones {
	titulo: string;
	icones: IconeOpcao[];
}

const g = (titulo: string, itens: [LucideIcon, string, string][]): GrupoIcones => ({
	titulo,
	icones: itens.map(([Icone, nome, rotulo]) => ({ Icone, nome, rotulo })),
});

export const GRUPOS_ICONES: GrupoIcones[] = [
	g('Elétrica', [
		[Zap, 'Zap', 'Energia / raio'], [Plug, 'Plug', 'Tomada'], [PlugZap, 'PlugZap', 'Tomada com energia'],
		[Cable, 'Cable', 'Cabo / fiação'], [Power, 'Power', 'Liga/desliga, disjuntor'], [Lightbulb, 'Lightbulb', 'Lâmpada'],
		[LampCeiling, 'LampCeiling', 'Luminária de teto'], [LampDesk, 'LampDesk', 'Luminária de mesa'], [Lamp, 'Lamp', 'Abajur'],
		[BatteryCharging, 'BatteryCharging', 'Bateria, nobreak'], [CircuitBoard, 'CircuitBoard', 'Quadro elétrico, placa'],
		[Gauge, 'Gauge', 'Medidor, relógio de energia'],
	]),
	g('Hidráulica', [
		[Droplets, 'Droplets', 'Água, vazamento'], [Droplet, 'Droplet', 'Gota, goteira'], [Waves, 'Waves', 'Infiltração, alagamento'],
		[Bath, 'Bath', 'Banheiro'], [ShowerHead, 'ShowerHead', 'Chuveiro'], [Toilet, 'Toilet', 'Vaso sanitário'],
		[GlassWater, 'GlassWater', 'Bebedouro, água potável'],
	]),
	g('Climatização', [
		[Snowflake, 'Snowflake', 'Ar-condicionado'], [AirVent, 'AirVent', 'Saída de ar, duto'], [Fan, 'Fan', 'Ventilador, exaustor'],
		[Wind, 'Wind', 'Ventilação'], [ThermometerSun, 'ThermometerSun', 'Calor'], [ThermometerSnowflake, 'ThermometerSnowflake', 'Frio'],
		[Thermometer, 'Thermometer', 'Temperatura'], [Heater, 'Heater', 'Aquecedor'], [Refrigerator, 'Refrigerator', 'Geladeira'],
		[Flame, 'Flame', 'Gás, fogo'],
	]),
	g('Obras e reparos', [
		[Wrench, 'Wrench', 'Manutenção geral, chave'], [Hammer, 'Hammer', 'Martelo, reparo'], [Drill, 'Drill', 'Furadeira, furação'],
		[Ruler, 'Ruler', 'Medição'], [PencilRuler, 'PencilRuler', 'Projeto, marcenaria'], [Construction, 'Construction', 'Obra, interdição'],
		[BrickWall, 'BrickWall', 'Alvenaria, parede'], [HardHat, 'HardHat', 'Capacete, equipe de obra'], [Pickaxe, 'Pickaxe', 'Demolição'],
		[Shovel, 'Shovel', 'Pá, entulho'], [Cog, 'Cog', 'Mecânica, engrenagem'], [Bolt, 'Bolt', 'Parafuso, fixação'],
		[Scissors, 'Scissors', 'Corte'],
	]),
	g('Pintura e acabamento', [
		[PaintRoller, 'PaintRoller', 'Pintura (rolo)'], [Paintbrush, 'Paintbrush', 'Pintura (pincel)'], [Brush, 'Brush', 'Escova, retoque'],
		[Grid3x3, 'Grid3x3', 'Piso, azulejo, forro'], [Layers, 'Layers', 'Revestimento, carpete'], [Blinds, 'Blinds', 'Persiana, cortina'],
	]),
	g('Portas, chaves e segurança', [
		[DoorOpen, 'DoorOpen', 'Porta aberta'], [DoorClosed, 'DoorClosed', 'Porta'], [KeyRound, 'KeyRound', 'Chave'], [Key, 'Key', 'Cópia de chave'],
		[Lock, 'Lock', 'Fechadura'], [LockKeyhole, 'LockKeyhole', 'Cadeado, armário com chave'], [Vault, 'Vault', 'Cofre'],
		[ShieldCheck, 'ShieldCheck', 'Segurança'], [ShieldAlert, 'ShieldAlert', 'Risco, ocorrência'], [Cctv, 'Cctv', 'Câmera de segurança'],
		[Siren, 'Siren', 'Alarme, sirene'], [BellRing, 'BellRing', 'Campainha'], [FireExtinguisher, 'FireExtinguisher', 'Extintor, incêndio'],
		[TriangleAlert, 'TriangleAlert', 'Atenção, perigo'], [LifeBuoy, 'LifeBuoy', 'Emergência, socorro'],
		[HeartPulse, 'HeartPulse', 'Primeiros socorros'], [Accessibility, 'Accessibility', 'Acessibilidade'],
	]),
	g('Mobiliário', [
		[Armchair, 'Armchair', 'Cadeira, poltrona'], [Sofa, 'Sofa', 'Sofá'], [Table2, 'Table2', 'Mesa'], [Archive, 'Archive', 'Arquivo, gaveteiro'],
		[Presentation, 'Presentation', 'Quadro, lousa'],
	]),
	g('Limpeza e jardinagem', [
		[SprayCan, 'SprayCan', 'Limpeza'], [Sparkles, 'Sparkles', 'Limpeza fina, higienização'], [Trash2, 'Trash2', 'Lixo, descarte'],
		[Recycle, 'Recycle', 'Reciclagem'], [Bug, 'Bug', 'Insetos, dedetização'], [Rat, 'Rat', 'Roedores, desratização'],
		[Leaf, 'Leaf', 'Folhas, poda'], [Trees, 'Trees', 'Árvores, jardim'], [Sprout, 'Sprout', 'Plantas, vasos'], [Flower, 'Flower', 'Paisagismo'],
	]),
	g('Copa e cozinha', [
		[Coffee, 'Coffee', 'Copa, café'], [CookingPot, 'CookingPot', 'Cozinha, fogão'], [Microwave, 'Microwave', 'Micro-ondas'],
		[UtensilsCrossed, 'UtensilsCrossed', 'Refeitório'], [WashingMachine, 'WashingMachine', 'Lavadora'],
	]),
	g('Mudanças e estoque', [
		[Truck, 'Truck', 'Transporte, caminhão'], [Forklift, 'Forklift', 'Carga pesada, empilhadeira'], [Package, 'Package', 'Caixa, material'],
		[PackageOpen, 'PackageOpen', 'Entrega, desembalar'], [Boxes, 'Boxes', 'Várias caixas, mudança'], [Container, 'Container', 'Caçamba, contêiner'],
		[Warehouse, 'Warehouse', 'Almoxarifado, depósito'], [ArrowLeftRight, 'ArrowLeftRight', 'Remanejamento, troca de lugar'],
	]),
	g('Prédio e áreas externas', [
		[Building2, 'Building2', 'Prédio'], [Fence, 'Fence', 'Grade, cerca'], [Signpost, 'Signpost', 'Placa, sinalização'],
		[SignpostBig, 'SignpostBig', 'Comunicação visual'], [Car, 'Car', 'Veículo'], [SquareParking, 'SquareParking', 'Estacionamento, garagem'],
		[Bike, 'Bike', 'Bicicletário'], [TrafficCone, 'TrafficCone', 'Isolamento de área'], [Umbrella, 'Umbrella', 'Cobertura, toldo'],
		[CloudRain, 'CloudRain', 'Chuva, telhado, calha'], [Sun, 'Sun', 'Sol, película'], [Mailbox, 'Mailbox', 'Correspondência, caixa de correio'],
	]),
	g('Equipamentos e TI', [
		[Projector, 'Projector', 'Projetor'], [MonitorPlay, 'MonitorPlay', 'Telão, vídeo'], [Monitor, 'Monitor', 'Monitor'], [Tv, 'Tv', 'Televisão'],
		[Speaker, 'Speaker', 'Som, caixa de som'], [Camera, 'Camera', 'Câmera, foto'], [Webcam, 'Webcam', 'Videoconferência'],
		[Printer, 'Printer', 'Impressora'], [Laptop, 'Laptop', 'Notebook'], [Phone, 'Phone', 'Telefone'], [Wifi, 'Wifi', 'Wi-Fi, rede'],
		[Router, 'Router', 'Roteador'], [Antenna, 'Antenna', 'Antena'],
	]),
	g('Administrativo', [
		[Handshake, 'Handshake', 'Atendimento, parceria'], [FileCheck, 'FileCheck', 'Documento, laudo'], [ClipboardList, 'ClipboardList', 'Vistoria, checklist'],
		[CalendarCheck, 'CalendarCheck', 'Agendamento, evento'], [AlarmClock, 'AlarmClock', 'Prazo, horário'], [Bell, 'Bell', 'Aviso'],
		[Megaphone, 'Megaphone', 'Comunicado'], [Tag, 'Tag', 'Etiqueta, patrimônio'], [UserCog, 'UserCog', 'Pessoas, acesso'],
	]),
];

/** Todos os ícones pelo nome salvo no banco. */
export const ICONES_CATALOGO: Record<string, LucideIcon> = Object.fromEntries(
	GRUPOS_ICONES.flatMap((grupo) => grupo.icones.map((i) => [i.nome, i.Icone])),
);

/** Ícone pelo nome salvo no banco; desconhecido/vazio cai na chave inglesa. */
export function iconeCatalogo(nome?: string | null): LucideIcon {
	return (nome && ICONES_CATALOGO[nome]) || Wrench;
}
