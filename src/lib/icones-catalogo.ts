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
	Accessibility, AirVent, AlarmClock, Antenna, Anvil, Archive, ArchiveRestore, Armchair, ArrowLeftRight,
	ArrowUpDown, Axe, Bath, BatteryCharging, BatteryWarning, Bell, BellRing, Bike, Biohazard, Bird, Blinds,
	Bolt, Boxes, BrickWall, Brush, Bug, Building2, Bus, Cable, CalendarCheck, Camera, Car, CarFront, Cctv,
	CircuitBoard, ClipboardList, Clock, CloudDrizzle, CloudRain, Coffee, Cog, Construction, Container,
	CookingPot, Cpu, CupSoda, Cylinder, DoorClosed, DoorOpen, Drill, Droplet, Droplets, Eraser, Factory, Fan,
	Fence, FileCheck, FileText, Filter, Fingerprint, FireExtinguisher, Flag, Flame, Flashlight, Flower,
	FolderOpen, Forklift, Frame, Fuel, Gauge, GlassWater, Grid3x3, Hammer, HandHelping, Handshake, HardDrive,
	HardHat, Headset, HeartPulse, Heater, Hourglass, House, HousePlug, IdCard, Image, Inbox, Key, KeyRound,
	Lamp, LampCeiling, LampDesk, Landmark, Laptop, Layers, Leaf, Library, LibraryBig, LifeBuoy, Lightbulb,
	LightbulbOff, Lock, LockKeyhole, Mail, Mailbox, Megaphone, Mic, Microwave, Monitor, MonitorPlay, Mouse,
	Package, PackageOpen, Paintbrush, PaintbrushVertical, PaintBucket, PaintRoller, PartyPopper, PencilRuler,
	Phone, PhoneCall, Pickaxe, Plug, PlugZap, Power, PowerOff, Presentation, Printer, Projector, Radio, Rat,
	Receipt, Recycle, Refrigerator, Router, Ruler, Sandwich, ScanFace, Scissors, Server, Shield, ShieldAlert,
	ShieldCheck, ShieldX, ShoppingCart, Shovel, ShowerHead, Shrub, Signpost, SignpostBig, Siren, Snowflake,
	Sofa, Sparkles, Speaker, SprayCan, Sprout, SquareParking, Squirrel, Stamp, Sun, Table2, Tag, Tent,
	Thermometer, ThermometerSnowflake, ThermometerSun, Timer, Toilet, TrafficCone, Trash2, TreePine, Trees,
	TriangleAlert, Truck, Tv, Umbrella, Unplug, Usb, UserCog, Users, Utensils, UtensilsCrossed, Vault, Video,
	Volume2, Warehouse, WashingMachine, Waves, Webcam, Weight, Wifi, Wind, Worm, Wrench, Zap, ZapOff, type LucideIcon,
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
		[ZapOff, 'ZapOff', 'Falta de energia'], [PowerOff, 'PowerOff', 'Desligado, sem energia'], [Unplug, 'Unplug', 'Desconectado, tomada solta'], [LightbulbOff, 'LightbulbOff', 'Lâmpada queimada'], [Flashlight, 'Flashlight', 'Lanterna, luz de emergência'], [BatteryWarning, 'BatteryWarning', 'Bateria fraca'], [HousePlug, 'HousePlug', 'Instalação elétrica'],
	]),
	g('Hidráulica', [
		[Droplets, 'Droplets', 'Água, vazamento'], [Droplet, 'Droplet', 'Gota, goteira'], [Waves, 'Waves', 'Infiltração, alagamento'],
		[Bath, 'Bath', 'Banheiro'], [ShowerHead, 'ShowerHead', 'Chuveiro'], [Toilet, 'Toilet', 'Vaso sanitário'],
		[GlassWater, 'GlassWater', 'Bebedouro, água potável'],
		[CloudDrizzle, 'CloudDrizzle', 'Goteira, gotejamento'], [Filter, 'Filter', 'Filtro de água'], [Cylinder, 'Cylinder', 'Caixa d’água, reservatório'],
	]),
	g('Climatização', [
		[Snowflake, 'Snowflake', 'Ar-condicionado'], [AirVent, 'AirVent', 'Saída de ar, duto'], [Fan, 'Fan', 'Ventilador, exaustor'],
		[Wind, 'Wind', 'Ventilação'], [ThermometerSun, 'ThermometerSun', 'Calor'], [ThermometerSnowflake, 'ThermometerSnowflake', 'Frio'],
		[Thermometer, 'Thermometer', 'Temperatura'], [Heater, 'Heater', 'Aquecedor'], [Refrigerator, 'Refrigerator', 'Geladeira'],
		[Flame, 'Flame', 'Gás, fogo'],
		[Fuel, 'Fuel', 'Gerador, combustível'], [Factory, 'Factory', 'Casa de máquinas'],
	]),
	g('Obras e reparos', [
		[Wrench, 'Wrench', 'Manutenção geral, chave'], [Hammer, 'Hammer', 'Martelo, reparo'], [Drill, 'Drill', 'Furadeira, furação'],
		[Ruler, 'Ruler', 'Medição'], [PencilRuler, 'PencilRuler', 'Projeto, marcenaria'], [Construction, 'Construction', 'Obra, interdição'],
		[BrickWall, 'BrickWall', 'Alvenaria, parede'], [HardHat, 'HardHat', 'Capacete, equipe de obra'], [Pickaxe, 'Pickaxe', 'Demolição'],
		[Shovel, 'Shovel', 'Pá, entulho'], [Cog, 'Cog', 'Mecânica, engrenagem'], [Bolt, 'Bolt', 'Parafuso, fixação'],
		[Scissors, 'Scissors', 'Corte'],
		[Axe, 'Axe', 'Corte, remoção'], [Anvil, 'Anvil', 'Serralheria'], [Weight, 'Weight', 'Carga, peso'],
	]),
	g('Pintura e acabamento', [
		[PaintRoller, 'PaintRoller', 'Pintura (rolo)'], [Paintbrush, 'Paintbrush', 'Pintura (pincel)'], [Brush, 'Brush', 'Escova, retoque'],
		[Grid3x3, 'Grid3x3', 'Piso, azulejo, forro'], [Layers, 'Layers', 'Revestimento, carpete'], [Blinds, 'Blinds', 'Persiana, cortina'],
		[PaintBucket, 'PaintBucket', 'Tinta, balde'], [PaintbrushVertical, 'PaintbrushVertical', 'Pincel fino, detalhes'], [Eraser, 'Eraser', 'Remoção de marcas, pichação'],
	]),
	g('Portas, chaves e segurança', [
		[DoorOpen, 'DoorOpen', 'Porta aberta'], [DoorClosed, 'DoorClosed', 'Porta'], [KeyRound, 'KeyRound', 'Chave'], [Key, 'Key', 'Cópia de chave'],
		[Lock, 'Lock', 'Fechadura'], [LockKeyhole, 'LockKeyhole', 'Cadeado, armário com chave'], [Vault, 'Vault', 'Cofre'],
		[ShieldCheck, 'ShieldCheck', 'Segurança'], [ShieldAlert, 'ShieldAlert', 'Risco, ocorrência'], [Cctv, 'Cctv', 'Câmera de segurança'],
		[Siren, 'Siren', 'Alarme, sirene'], [BellRing, 'BellRing', 'Campainha'], [FireExtinguisher, 'FireExtinguisher', 'Extintor, incêndio'],
		[TriangleAlert, 'TriangleAlert', 'Atenção, perigo'], [LifeBuoy, 'LifeBuoy', 'Emergência, socorro'],
		[HeartPulse, 'HeartPulse', 'Primeiros socorros'], [Accessibility, 'Accessibility', 'Acessibilidade'],
		[Shield, 'Shield', 'Proteção'], [ShieldX, 'ShieldX', 'Acesso bloqueado'], [Fingerprint, 'Fingerprint', 'Controle de acesso, catraca'], [IdCard, 'IdCard', 'Crachá'], [ScanFace, 'ScanFace', 'Reconhecimento facial'], [Biohazard, 'Biohazard', 'Risco biológico'],
	]),
	g('Mobiliário', [
		[Armchair, 'Armchair', 'Cadeira, poltrona'], [Sofa, 'Sofa', 'Sofá'], [Table2, 'Table2', 'Mesa'], [Archive, 'Archive', 'Arquivo, gaveteiro'],
		[Presentation, 'Presentation', 'Quadro, lousa'],
		[Library, 'Library', 'Estante'], [LibraryBig, 'LibraryBig', 'Arquivo deslizante, estante grande'], [Frame, 'Frame', 'Quadro na parede'], [Image, 'Image', 'Quadro decorativo'], [Clock, 'Clock', 'Relógio de parede'],
	]),
	g('Limpeza e jardinagem', [
		[SprayCan, 'SprayCan', 'Limpeza'], [Sparkles, 'Sparkles', 'Limpeza fina, higienização'], [Trash2, 'Trash2', 'Lixo, descarte'],
		[Recycle, 'Recycle', 'Reciclagem'], [Bug, 'Bug', 'Insetos, dedetização'], [Rat, 'Rat', 'Roedores, desratização'],
		[Leaf, 'Leaf', 'Folhas, poda'], [Trees, 'Trees', 'Árvores, jardim'], [Sprout, 'Sprout', 'Plantas, vasos'], [Flower, 'Flower', 'Paisagismo'],
		[Bird, 'Bird', 'Pombos, aves'], [Squirrel, 'Squirrel', 'Animais'], [Worm, 'Worm', 'Pragas no jardim'], [Shrub, 'Shrub', 'Arbusto, cerca viva'], [TreePine, 'TreePine', 'Árvore'],
	]),
	g('Copa e cozinha', [
		[Coffee, 'Coffee', 'Copa, café'], [CookingPot, 'CookingPot', 'Cozinha, fogão'], [Microwave, 'Microwave', 'Micro-ondas'],
		[UtensilsCrossed, 'UtensilsCrossed', 'Refeitório'], [WashingMachine, 'WashingMachine', 'Lavadora'],
		[CupSoda, 'CupSoda', 'Bebidas, máquina de venda'], [Sandwich, 'Sandwich', 'Lanche'], [Utensils, 'Utensils', 'Talheres'],
	]),
	g('Mudanças e estoque', [
		[Truck, 'Truck', 'Transporte, caminhão'], [Forklift, 'Forklift', 'Carga pesada, empilhadeira'], [Package, 'Package', 'Caixa, material'],
		[PackageOpen, 'PackageOpen', 'Entrega, desembalar'], [Boxes, 'Boxes', 'Várias caixas, mudança'], [Container, 'Container', 'Caçamba, contêiner'],
		[Warehouse, 'Warehouse', 'Almoxarifado, depósito'], [ArrowLeftRight, 'ArrowLeftRight', 'Remanejamento, troca de lugar'],
		[ArchiveRestore, 'ArchiveRestore', 'Desarquivamento'], [ShoppingCart, 'ShoppingCart', 'Compra, carrinho'],
	]),
	g('Prédio e áreas externas', [
		[Building2, 'Building2', 'Prédio'], [Fence, 'Fence', 'Grade, cerca'], [Signpost, 'Signpost', 'Placa, sinalização'],
		[SignpostBig, 'SignpostBig', 'Comunicação visual'], [Car, 'Car', 'Veículo'], [SquareParking, 'SquareParking', 'Estacionamento, garagem'],
		[Bike, 'Bike', 'Bicicletário'], [TrafficCone, 'TrafficCone', 'Isolamento de área'], [Umbrella, 'Umbrella', 'Cobertura, toldo'],
		[CloudRain, 'CloudRain', 'Chuva, telhado, calha'], [Sun, 'Sun', 'Sol, película'], [Mailbox, 'Mailbox', 'Correspondência, caixa de correio'],
		[ArrowUpDown, 'ArrowUpDown', 'Elevador'], [House, 'House', 'Imóvel'], [Landmark, 'Landmark', 'Edifício público, fachada'], [Flag, 'Flag', 'Mastro, bandeira'], [Bus, 'Bus', 'Ônibus, ponto'], [CarFront, 'CarFront', 'Vaga, garagem'],
	]),
	g('Equipamentos e TI', [
		[Projector, 'Projector', 'Projetor'], [MonitorPlay, 'MonitorPlay', 'Telão, vídeo'], [Monitor, 'Monitor', 'Monitor'], [Tv, 'Tv', 'Televisão'],
		[Speaker, 'Speaker', 'Som, caixa de som'], [Camera, 'Camera', 'Câmera, foto'], [Webcam, 'Webcam', 'Videoconferência'],
		[Printer, 'Printer', 'Impressora'], [Laptop, 'Laptop', 'Notebook'], [Phone, 'Phone', 'Telefone'], [Wifi, 'Wifi', 'Wi-Fi, rede'],
		[Router, 'Router', 'Roteador'], [Antenna, 'Antenna', 'Antena'],
		[Cpu, 'Cpu', 'Computador'], [Server, 'Server', 'Servidor, rack'], [HardDrive, 'HardDrive', 'Armazenamento'], [Usb, 'Usb', 'Cabo USB'], [Mouse, 'Mouse', 'Mouse'], [Headset, 'Headset', 'Fone, atendimento'], [PhoneCall, 'PhoneCall', 'Ramal, ligação'], [Radio, 'Radio', 'Rádio comunicador'], [Video, 'Video', 'Gravação, vídeo'],
	]),
	g('Eventos e reuniões', [
		[Users, 'Users', 'Reunião, equipe'], [Mic, 'Mic', 'Microfone'], [Volume2, 'Volume2', 'Som ambiente'],
		[PartyPopper, 'PartyPopper', 'Evento, festa'], [Tent, 'Tent', 'Tenda, evento externo'],
	]),
	g('Administrativo', [
		[Handshake, 'Handshake', 'Atendimento, parceria'], [FileCheck, 'FileCheck', 'Documento, laudo'], [ClipboardList, 'ClipboardList', 'Vistoria, checklist'],
		[CalendarCheck, 'CalendarCheck', 'Agendamento, evento'], [AlarmClock, 'AlarmClock', 'Prazo, horário'], [Bell, 'Bell', 'Aviso'],
		[Megaphone, 'Megaphone', 'Comunicado'], [Tag, 'Tag', 'Etiqueta, patrimônio'], [UserCog, 'UserCog', 'Pessoas, acesso'],
		[FileText, 'FileText', 'Ofício, documento'], [FolderOpen, 'FolderOpen', 'Processo, pasta'], [Inbox, 'Inbox', 'Protocolo, entrada'], [Mail, 'Mail', 'E-mail'], [Stamp, 'Stamp', 'Carimbo'], [Receipt, 'Receipt', 'Nota, recibo'], [Hourglass, 'Hourglass', 'Aguardando'], [Timer, 'Timer', 'Tempo, cronômetro'], [HandHelping, 'HandHelping', 'Apoio, ajuda'],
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
